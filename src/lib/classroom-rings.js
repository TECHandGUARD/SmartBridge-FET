import { bookingClassroomState, internalClassroomLink } from './booking-session.js';

export const CLASSROOM_TONES = [
  { id:'first-bell', label:'First Bell', notes:[[523.25,0,.18],[783.99,.22,.28],[523.25,.65,.18],[783.99,.87,.26]] },
  { id:'bridge-pulse', label:'Bridge Pulse', notes:[[392,0,.11],[493.88,.15,.11],[587.33,.31,.16],[493.88,.52,.13],[659.25,.7,.26]] },
  { id:'study-chime', label:'Study Chime', notes:[[659.25,0,.21],[587.33,.23,.23],[440,.48,.38]] },
];
export const CLASSROOM_VOLUME_LEVELS = [
  {id:'medium',label:'Medium',gain:.20},
  {id:'high',label:'High',gain:.40},
  {id:'extra-clear',label:'Extra clear',gain:.55},
];
export const DEFAULT_CLASSROOM_VOLUME='high';
export const normalizeClassroomVolume=id=>CLASSROOM_VOLUME_LEVELS.some(level=>level.id===id)?id:DEFAULT_CLASSROOM_VOLUME;
export const RING_GRACE_MS=90_000;

export function classroomRingCandidate(booking, userId, now=Date.now(), origin=globalThis.location?.origin) {
  if (!booking?.id || !userId || ![booking.student_id,booking.tutor_id].includes(userId)) return null;
  const state=bookingClassroomState(booking,now);
  // External meetings and direct links to other bookings are not SmartBridge calls.
  const link=internalClassroomLink(booking,origin);
  if (!link || !['ready','early'].includes(state.kind)) return null;
  const starts=Date.parse(booking.start_time || `${booking.date}T${booking.time}+02:00`);
  if (!Number.isFinite(starts) || now > starts+RING_GRACE_MS) return null;
  return {id:booking.id, starts, subject:booking.subject, link, key:booking.id+':'+starts};
}

export function classroomRingAllowedOnPath(path) {
  return !/^\/(?:live-classroom|virtual-meetings)(?:\/|$)/i.test(path);
}

export function playClassroomTone(context, toneId, volumeId=DEFAULT_CLASSROOM_VOLUME) {
  if (context?.state!=='running') return false;
  const tone=CLASSROOM_TONES.find(t=>t.id===toneId);
  if (!tone) return false;
  const volume=CLASSROOM_VOLUME_LEVELS.find(level=>level.id===normalizeClassroomVolume(volumeId)).gain;
  const start=context.currentTime+.015;
  for (const [pitch, delay, duration] of tone.notes) {
    const oscillator=context.createOscillator(), gain=context.createGain();
    const t=start+delay;
    oscillator.type='sine'; oscillator.frequency.value=pitch;
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.exponentialRampToValueAtTime(volume,t+.018);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    oscillator.connect(gain);gain.connect(context.destination);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    oscillator.start(t);oscillator.stop(t+duration+.015);
  }
  return true;
}
