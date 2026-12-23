#!/usr/bin/env bash
# CI only: two private network namespaces, no default routes, one local coturn.
# Never run this against live infrastructure or a shared runner.
set -euo pipefail
[[ "${GITHUB_ACTIONS:-}" == true && "${RUNNER_ENVIRONMENT:-}" == github-hosted ]] || { echo 'Refusing non-GitHub-hosted environment'; exit 1; }
for tool in ip socat turnserver openssl; do command -v "$tool" >/dev/null; done
NODE=$(command -v node)
LAB=$(mktemp -d)
NS_A="sb-learner-$$"; NS_B="sb-tutor-$$"
HA="sbaH$$"; PA="sbaP$$"; HB="sbbH$$"; PB="sbbP$$"
PIDS=(); CREATED=()
cleanup() {
  rc=$?
  trap - EXIT
  if [[ "$rc" != 0 ]]; then
    echo "Disposable network test failed (exit $rc); inspect the test assertion above."
    for log in "$LAB"/browser-*.log; do [[ -f "$log" ]] && tail -n 8 "$log" || :; done
  fi
  for ns in "${CREATED[@]}"; do
    sudo ip netns pids "$ns" | xargs -r sudo kill 2>/dev/null || :
    sudo ip netns del "$ns" 2>/dev/null || :
  done
  for pid in "${PIDS[@]}"; do kill "$pid" 2>/dev/null || :; done
  rm -rf "$LAB"
  exit "$rc"
}
trap cleanup EXIT
setup_lane(){
  local ns=$1 host_if=$2 peer_if=$3 host_ip=$4 peer_ip=$5 label=$6
  sudo ip netns add "$ns"; CREATED+=("$ns")
  sudo ip link add "$host_if" type veth peer name "$peer_if"
  sudo ip link set "$peer_if" netns "$ns"
  sudo ip addr add "$host_ip/30" dev "$host_if"
  sudo ip link set "$host_if" up
  sudo ip -n "$ns" addr add "$peer_ip/30" dev "$peer_if"
  sudo ip -n "$ns" link set "$peer_if" up
  sudo ip -n "$ns" link set lo up
  # Both isolated browsers use the same secure loopback origin, but traffic travels over different veths.
  socat "TCP-LISTEN:15192,bind=$host_ip,reuseaddr,fork" TCP:127.0.0.1:5192 >"$LAB/proxy-$label-app.log" 2>&1 & PIDS+=("$!")
  socat "TCP-LISTEN:15421,bind=$host_ip,reuseaddr,fork" TCP:127.0.0.1:54321 >"$LAB/proxy-$label-db.log" 2>&1 & PIDS+=("$!")
  sudo ip netns exec "$ns" socat TCP-LISTEN:5192,bind=127.0.0.1,reuseaddr,fork "TCP:$host_ip:15192" >"$LAB/loop-$label-app.log" 2>&1 &
  sudo ip netns exec "$ns" socat TCP-LISTEN:54321,bind=127.0.0.1,reuseaddr,fork "TCP:$host_ip:15421" >"$LAB/loop-$label-db.log" 2>&1 &
  [[ -z "$(sudo ip -n "$ns" route show default)" ]] || { echo 'Unexpected internet route'; exit 1; }
  if sudo ip netns exec "$ns" ip route get 1.1.1.1 >/dev/null 2>&1; then echo 'Unexpected public route';exit 1; fi
}
setup_lane "$NS_A" "$HA" "$PA" 10.231.1.1 10.231.1.2 learner
setup_lane "$NS_B" "$HB" "$PB" 10.231.2.1 10.231.2.2 tutor
if sudo ip netns exec "$NS_A" ip route get 10.231.2.2 >/dev/null 2>&1 || sudo ip netns exec "$NS_B" ip route get 10.231.1.2 >/dev/null 2>&1; then echo 'Unexpected direct route between browser networks';exit 1;fi
echo 'PASS: two independently routed private browser networks; neither has a public or peer route.'
TURN_USER="fixture"; TURN_PASSWORD=$(openssl rand -hex 16)
turnserver -n --listening-ip=10.231.1.1 --listening-ip=10.231.2.1 --relay-ip=10.231.1.1 --listening-port=3478 --min-port=49180 --max-port=49210 --realm=smartbridge.invalid --lt-cred-mech --user="$TURN_USER:$TURN_PASSWORD" --no-tls --no-dtls --no-cli --no-multicast-peers --pidfile="$LAB/turn.pid" --log-file=stdout --simple-log >"$LAB/turn.log" 2>&1 & PIDS+=("$!")
# Run browsers as the runner user, not root. Only the per-lane host can reach the private control port.
launch_lane(){
 local ns=$1 ip=$2 label=$3
 sudo ip netns exec "$ns" runuser -u "$(id -un)" -- env HOME="$HOME" PATH="$PATH" GITHUB_ACTIONS=true PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}" "$NODE" tests/ci-isolated-browser-server.cjs "$ip" "$LAB/$label.endpoint" >"$LAB/browser-$label.log" 2>&1 &
}
launch_lane "$NS_A" 10.231.1.2 learner
launch_lane "$NS_B" 10.231.2.2 tutor
for _ in {1..100}; do [[ -s "$LAB/learner.endpoint" && -s "$LAB/tutor.endpoint" ]] && break; sleep .3; done
[[ -s "$LAB/learner.endpoint" && -s "$LAB/tutor.endpoint" ]] || { echo 'Browser servers did not start';exit 1; }
kill -0 "${PIDS[-1]}" || { echo 'Disposable TURN did not start';exit 1; }
SMARTBRIDGE_ISOLATED_RELAY=1 SB_TEST_BROWSER_A="$(cat "$LAB/learner.endpoint")" SB_TEST_BROWSER_B="$(cat "$LAB/tutor.endpoint")" SB_TEST_TURN_USER="$TURN_USER" SB_TEST_TURN_PASSWORD="$TURN_PASSWORD" "$NODE" tests/local-supabase-services.cjs
