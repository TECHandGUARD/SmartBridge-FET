import CallChat from '@/components/live/CallChat';
import {useCallChat} from '@/lib/use-call-chat';
import {CallButton,CallWorkspace,VideoPlaceholder} from '@/components/live/CallStudio';
import {DEFAULT_ICE_SERVERS,getCallIceConfig,applyCallQuality,selectedCallRoute} from '@/lib/call-network';
import CallNetworkControls from '@/components/live/CallNetworkControls';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, CameraOff, Mic, MicOff, MonitorUp, PhoneOff, RefreshCw, ShieldCheck, Video, Headphones, Presentation } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { supabase } from '@/lib/supabaseClient';
import {withTimeout} from '@/lib/auth-utils';
import {TUTOR_ROLES} from '@/lib/navigation';

import {requestCallMedia,callMediaError} from '@/lib/call-media';
import {useSlidePresentation} from '@/lib/use-slide-presentation';
const SlidePresentation=lazy(()=>import('@/components/live/SlidePresentation'));


const CONNECTION_HINT_DELAY = 18_000;
const SIGNAL_KINDS = new Set(['offer','answer','ice','ready','leave']);
const liveWindowMessage = 'The classroom opens 20 minutes before a confirmed session and closes 30 minutes after it ends.';
const errors = error => error instanceof Error ? error.message : 'Unable to connect. Try again.';
const getMedia = mode => requestCallMedia(mode);

export default function LiveClassroom() {
  const [compactVideos,setCompactVideos]=useState(false);
  const { bookingId } = useParams();
  const { user } = useAuth();
  const chat=useCallChat(bookingId,user?.id);
  const [booking, setBooking] = useState(null);
  const {transport,received}=useSlidePresentation(bookingId,user?.id,booking?[booking.tutor_id]:[]);
  const [status, setStatus] = useState('Checking your booking…');
  const [error, setError] = useState('');
  const [accessRevision, setAccessRevision] = useState(0);
  const [canRecheckAccess, setCanRecheckAccess] = useState(false);
  const [mediaConnected, setMediaConnected] = useState(false);
  const [slowConnection, setSlowConnection] = useState(false);
  const [offline, setOffline] = useState(() => navigator.onLine === false);
  const [isLowData, setIsLowData] = useState(false);
  const rejoinHeading = useRef(null);
  const focusJoinOptions = useRef(false);
  const [authorized, setAuthorized] = useState(false);
  const [joined, setJoined] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [canShare,setCanShare]=useState(()=>typeof navigator.mediaDevices?.getDisplayMedia==='function');
  const [quality,setQuality]=useState('saver'),[relayOnly,setRelayOnly]=useState(false),[network,setNetwork]=useState(null),[route,setRoute]=useState(null);
  const qualityRef=useRef('saver'),relayOnlyRef=useRef(false),receiveVideo=useRef(true),iceConfig=useRef({iceServers:DEFAULT_ICE_SERVERS,relayAvailable:false,expiresAt:0}),networkResume=useRef(null),restartTimer=useRef(null),lastRestart=useRef(0),lastRotation=useRef(0);
  relayOnlyRef.current=relayOnly;
  const [sharing, setSharing] = useState(false),[playbackBlocked,setPlaybackBlocked]=useState(false);
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const localStream = useRef(null);
  const screenStream = useRef(null);
  const peer = useRef(null);
  const channel = useRef(null);
  const pendingIce = useRef([]);
  const lastSignal = useRef(null);
  const sentOffer = useRef(false);
  const sessionId = useRef(null);
  const remoteSession = useRef(null);
  const retiredSessions = useRef(new Set());
  const signalQueue = useRef(Promise.resolve());
  const pollTimer = useRef(null);
  const accessTimer = useRef(null);
  const joining = useRef(false);
  const generation = useRef(0);
  const [connecting, setConnecting] = useState(false);
  const active = useRef(false);
  const role = booking?.tutor_id === user?.id ? 'tutor' : 'learner';
  const recipientId = booking ? (role === 'tutor' ? booking.student_id : booking.tutor_id) : null;


  const send = useCallback(async (kind, payload = {}) => {
    if (!SIGNAL_KINDS.has(kind) || !booking || !user?.id || !recipientId || !active.current) return;
    const { error: sendError } = await supabase.from('classroom_signals').insert({
      booking_id: booking.id, sender_id: user.id, recipient_id: recipientId, kind,
      payload: { ...payload, session_id: sessionId.current,
        target_session: kind === 'ready' && !payload.ack ? null : remoteSession.current }
    });
    if (sendError) throw sendError;
  }, [booking,recipientId,user?.id]);

  const drainIce = useCallback(async () => {
    const pc = peer.current;
    if (!pc?.remoteDescription) return;
    while (pendingIce.current.length) {
      const candidate = pendingIce.current.shift();
      try { await pc.addIceCandidate(candidate); } catch { /* stale network candidate */ }
    }
  }, []);

  const makeOffer = useCallback(async (restart=false) => {
    const pc = peer.current;
    if (!pc || sentOffer.current || !active.current) return;
    sentOffer.current = true;
    try {
      const offer = await pc.createOffer({iceRestart:restart});
      await pc.setLocalDescription(offer);
      if (!active.current || peer.current !== pc) return;
      await send('offer',{ sdp: pc.localDescription?.sdp, type: 'offer' });
      if (active.current) setStatus(pc.connectionState==='connected'?'Live — secure peer-to-peer connection':'Invitation sent. Waiting for learner…');
    } catch (e) { sentOffer.current = false; if (pc.signalingState === 'have-local-offer') await pc.setLocalDescription({type:'rollback'}).catch(()=>{}); if (active.current) setError(errors(e)); }
  }, [send]);

  const createPeer = useCallback(() => {
    transport.detach(recipientId);
    chat.transport.detach(recipientId);
    peer.current?.close();
    setMediaConnected(false);
    pendingIce.current = [];
    sentOffer.current = false;
    const pc = new RTCPeerConnection({iceServers:iceConfig.current.iceServers,iceTransportPolicy:relayOnlyRef.current?'relay':'all'});
      peer.current = pc;
      transport.attach(pc,recipientId,role==='tutor');
      chat.transport.attach(pc,recipientId,role==='tutor');
      localStream.current.getTracks().forEach(track => pc.addTrack(
        track.kind === 'video' && screenStream.current ? screenStream.current.getVideoTracks()[0] : track,
        localStream.current));
      for(const kind of ['audio','video'])if(!localStream.current.getTracks().some(track=>track.kind===kind))pc.addTransceiver(kind,{direction:kind==='video'&&!receiveVideo.current?'inactive':'recvonly'});
      pc.ontrack = event => { if (remoteVideo.current) {remoteVideo.current.srcObject = event.streams[0];remoteVideo.current.play()?.catch(problem=>{if(problem.name==='NotAllowedError'&&active.current&&peer.current===pc)setPlaybackBlocked(true);});} setStatus(pc.connectionState==='connected'?'Live — secure peer-to-peer connection':'Connecting media…'); };
      pc.onicecandidate = event => { if (event.candidate && active.current && peer.current === pc) send('ice',{ candidate: event.candidate.toJSON() }).catch(e=>setError(errors(e))); };
      pc.onconnectionstatechange = () => {
        if (!active.current || peer.current !== pc) return;
        setMediaConnected(pc.connectionState==='connected');
        if (pc.connectionState==='connected') { clearTimeout(restartTimer.current);restartTimer.current=null;applyCallQuality(pc,qualityRef.current);selectedCallRoute(pc).then(value=>{if(active.current&&peer.current===pc)setRoute(value);}).catch(()=>{});setError(''); setStatus('Live — secure peer-to-peer connection'); }
        if(['failed','disconnected'].includes(pc.connectionState)&&!restartTimer.current)restartTimer.current=setTimeout(()=>{restartTimer.current=null;networkResume.current?.();},pc.connectionState==='failed'?500:3000);
        if(pc.connectionState==='failed')setError('Reconnecting this call. Try relay connection mode or audio and slides if the network stays blocked.');
        if (pc.connectionState==='disconnected') setStatus('Connection interrupted. Trying to reconnect…');
      };
      pc.oniceconnectionstatechange=pc.onconnectionstatechange;

    return pc;
  }, [send,transport,chat.transport,recipientId,role]);

  const handleSignal = useCallback(async message => {
    if (!active.current || !peer.current || !booking || message.booking_id!==booking.id || message.sender_id!==recipientId || message.recipient_id!==user?.id) return;
    if (lastSignal.current?.has(message.id)) return;
    const payload = message.payload || {};
    if (!payload.session_id || retiredSessions.current.has(payload.session_id)) return;
    if (payload.target_session && payload.target_session !== sessionId.current) return;
    if (message.kind !== 'ready' && (payload.target_session !== sessionId.current || payload.session_id !== remoteSession.current)) return;
    lastSignal.current?.add(message.id);
    let pc = peer.current;
    try {
      if((message.kind==='ready'||message.kind==='offer')&&(!iceConfig.current.expiresAt||iceConfig.current.expiresAt<Date.now()+30000)){
        const fresh=await getCallIceConfig(supabase,'classroom',booking.id);if(!active.current||peer.current!==pc)return;if(fresh.relayAvailable||!iceConfig.current.relayAvailable)iceConfig.current=fresh;
        pc.setConfiguration({iceServers:iceConfig.current.iceServers,iceTransportPolicy:relayOnlyRef.current?'relay':'all'});
      }
      if (message.kind==='ready') {
        if (remoteSession.current !== payload.session_id) {
          if (remoteSession.current) retiredSessions.current.add(remoteSession.current);
          remoteSession.current = payload.session_id;
          pc = createPeer();
        }
        if (!payload.ack) await send('ready', {ack:true});
        if (role==='tutor'){if(payload.restart)sentOffer.current=false;await makeOffer(!!payload.restart);}
      } else if (payload.target_session !== sessionId.current || payload.session_id !== remoteSession.current) {
        return;
      } else if (message.kind==='offer' && role==='learner') {
        if (pc.signalingState!=='stable') return;
        await pc.setRemoteDescription({ type:'offer', sdp:message.payload?.sdp });
        if(!receiveVideo.current)for(const transceiver of pc.getTransceivers())if(transceiver.receiver.track.kind==='video')transceiver.direction='inactive';
        await drainIce();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (!active.current || peer.current !== pc) return;
        await send('answer',{ type:'answer',sdp:pc.localDescription?.sdp });
        setStatus(pc.connectionState==='connected'?'Live — secure peer-to-peer connection':'Connecting to tutor…');
      } else if (message.kind==='answer' && role==='tutor' && pc.signalingState==='have-local-offer') {
        await pc.setRemoteDescription({ type:'answer', sdp:message.payload?.sdp });
        await drainIce();
        if(pc.connectionState==='connected')setStatus('Live — secure peer-to-peer connection');
      } else if (message.kind==='ice' && message.payload?.candidate) {
        const candidate = message.payload.candidate;
        if (pc.remoteDescription) await pc.addIceCandidate(candidate);
        else pendingIce.current.push(candidate);
      } else if (message.kind==='leave') {
        retiredSessions.current.add(remoteSession.current);
        remoteSession.current = null;
        createPeer();
        if (remoteVideo.current) remoteVideo.current.srcObject = null;
        setStatus('The other participant left. Waiting for them to rejoin…');
      }
    } catch (e) { setError('Connection negotiation failed: '+errors(e)); }
  }, [booking,recipientId,user?.id,role,makeOffer,send,drainIce,createPeer]);

  const stop = useCallback(() => {
    transport.reset();
    chat.transport.reset();
    clearTimeout(restartTimer.current);restartTimer.current=null;networkResume.current=null;lastRestart.current=0;setRoute(null);setPlaybackBlocked(false);
    active.current = false;
    generation.current += 1;
    joining.current = false;
    clearInterval(pollTimer.current);
    clearInterval(accessTimer.current);
    channel.current && supabase.removeChannel(channel.current);
    channel.current = null;
    screenStream.current?.getTracks().forEach(track => track.stop());
    screenStream.current = null;
    localStream.current?.getTracks().forEach(track => track.stop());
    localStream.current = null;
    peer.current?.close();
    peer.current = null;
    pendingIce.current = [];
    sentOffer.current = false;
    remoteSession.current = null;
    sessionId.current = null;
    retiredSessions.current.clear();
    lastSignal.current = null;
    if (localVideo.current) localVideo.current.srcObject = null;
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    setJoined(false);
    setMediaConnected(false);
    setSlowConnection(false);
    setIsLowData(false);
    setConnecting(false);
    setMuted(false);
    setCameraOff(false);
    setSharing(false);
    setStatus('You left the classroom');
  }, [transport,chat.transport]);

  useEffect(() => {
    stop();
    setAuthorized(false);
    setCanRecheckAccess(false);
    setBooking(null);
    setError('');
    setStatus('Checking your booking…');
    let cancelled = false;
    const load = async () => {
      if (!user?.id || !bookingId) return;
      const { data: allowed, error: permissionError } = await withTimeout(supabase.rpc('can_join_live_classroom', { booking_key: bookingId }), 8000);
      if (cancelled) return;
      if (permissionError) throw permissionError;
      if (!allowed) { setStatus(liveWindowMessage); setCanRecheckAccess(true); setError('Access denied or session not ready. The booking must be confirmed and within the joining window. Paid sessions also require verified payment.'); return; }
      const { data, error: bookingError } = await withTimeout(supabase.from('tutor_bookings').select('id,tutor_id,student_id,subject,date,time,duration_hours,status,is_intro').eq('id',bookingId).single(), 8000);
      if (cancelled) return;
      if (bookingError) throw bookingError;
      if (!data || ![data.tutor_id,data.student_id].includes(user.id)) { setError('This booking is unavailable.'); return; }
      setBooking(data);
      setAuthorized(true);
      setStatus('Ready to join your private classroom');
    };
    load().catch(() => { if (!cancelled) {
      setStatus('Booking check interrupted');
      setError('We couldn’t check your booking. Check your connection and try again.');
      setCanRecheckAccess(true);
    } });
    return () => { cancelled = true; stop(); };
  }, [bookingId,user?.id,stop,accessRevision]);

  useEffect(() => {
    setSlowConnection(false);
    if (!joined || mediaConnected) return;
    const timer = setTimeout(() => setSlowConnection(true), CONNECTION_HINT_DELAY);
    return () => clearTimeout(timer);
  }, [joined, mediaConnected]);
  useEffect(() => {
    const update = () => setOffline(navigator.onLine === false);
    window.addEventListener('offline', update);
    window.addEventListener('online', update);
    return () => { window.removeEventListener('offline', update); window.removeEventListener('online', update); };
  }, []);
  useEffect(() => {
    if (!joined && !connecting && focusJoinOptions.current) {
      focusJoinOptions.current = false;
      rejoinHeading.current?.focus();
    }
  }, [joined, connecting]);
  useEffect(()=>{qualityRef.current=quality;if(peer.current)applyCallQuality(peer.current,quality);},[quality]);
  useEffect(()=>{const resume=()=>{if(active.current)networkResume.current?.();};const visible=()=>{if(document.visibilityState==='visible'&&peer.current?.connectionState!=='connected')resume();};const connection=/** @type {any} */(navigator).connection;window.addEventListener('online',resume);document.addEventListener('visibilitychange',visible);connection?.addEventListener?.('change',resume);return()=>{window.removeEventListener('online',resume);document.removeEventListener('visibilitychange',visible);connection?.removeEventListener?.('change',resume);};},[]);
  const join = async (mode='video') => {
    if (!authorized || !booking || offline || joining.current || active.current) return;
    joining.current = true;
    setConnecting(true);
    const attempt = ++generation.current;
    setError('');
    const lowData = mode === 'audioSlides' || mode === 'listenSlides';
    const captureMode = mode === 'listenSlides' ? 'listen' : lowData ? 'audio' : mode;
    setStatus(captureMode === 'listen' ? 'Checking your booking…' : captureMode === 'audio' ? 'Requesting microphone…' : 'Requesting camera and microphone…');
    try {
      // Capture follows the user's tap directly, for browsers that require a gesture.
      const stream = await getMedia(captureMode);
      if (attempt !== generation.current) { stream.getTracks().forEach(track => track.stop()); return; }
      receiveVideo.current = !lowData;
      localStream.current = stream;
      const { data: allowed, error: checkError } = await withTimeout(supabase.rpc('can_join_live_classroom', { booking_key: booking.id }), 8000);
      if (attempt !== generation.current) return;
      if (checkError) throw new Error('We couldn’t verify your booking. Try joining again.');
      if (!allowed) {
        stop(); setAuthorized(false); setCanRecheckAccess(true); setError(liveWindowMessage);
        return;
      }
      const config=await getCallIceConfig(supabase,'classroom',booking.id);setNetwork(config);if(attempt!==generation.current)return;if(relayOnly&&!config.relayAvailable)throw new Error('The relay is unavailable. Try automatic connection mode or retry shortly.');iceConfig.current=config;lastRotation.current=Date.now();
      setMuted(!stream.getAudioTracks().length);setCameraOff(!stream.getVideoTracks().length);
      if (localVideo.current) localVideo.current.srcObject = stream;
      active.current = true;
      lastSignal.current = new Set();
      sessionId.current = crypto.randomUUID();
      remoteSession.current = null;
      signalQueue.current = Promise.resolve();
      createPeer();
      networkResume.current=()=>{
        if(!active.current||Date.now()-lastRestart.current<8000)return;lastRestart.current=Date.now();lastRotation.current=Date.now();
        signalQueue.current=signalQueue.current.then(async()=>{
          const pc=peer.current;if(!pc||!active.current)return;
          const fresh=await getCallIceConfig(supabase,'classroom',booking.id,{force:true});if(!active.current||pc!==peer.current)return;
          if(fresh.relayAvailable||!iceConfig.current.relayAvailable)iceConfig.current=fresh;
          pc.setConfiguration({iceServers:iceConfig.current.iceServers,iceTransportPolicy:relayOnlyRef.current?'relay':'all'});
          if(role==='tutor'&&pc.signalingState==='stable'){sentOffer.current=false;await makeOffer(true);}else if(role!=='tutor')await send('ready',{restart:true});
        }).catch(e=>{if(active.current)setError(errors(e));});
      };
      setIsLowData(lowData);
      setJoined(true);
      setStatus('Waiting for the other participant…');
      // Serialize SDP and ICE operations; realtime and recovery may deliver duplicates.
      const enqueue = signal => {
        signalQueue.current = signalQueue.current.then(() => {
          if (attempt === generation.current) return handleSignal(signal);
        }).catch(e => { if (active.current) setError(errors(e)); });
        return signalQueue.current;
      };
      let cursor = new Date(Date.now()-60000).toISOString();
      let polling = false;
      let lastReady = 0;
      const recover = async () => {
        if (!active.current || polling || attempt !== generation.current) return;
        polling = true;
        try {
          const { data, error: historyError } = await supabase.from('classroom_signals').select('*')
            .eq('booking_id',booking.id).eq('recipient_id',user.id).gte('created_at',cursor)
            .order('created_at',{ascending:true}).order('id',{ascending:true}).limit(1000);
          if (attempt !== generation.current) return;
          if (historyError) throw historyError;
          for (const signal of data || []) await enqueue(signal);
          if (data?.length) cursor = new Date(new Date(data.at(-1).created_at).getTime()-1000).toISOString();
          if (Date.now()-lastReady > 5000 && peer.current?.connectionState !== 'connected') {
            await send('ready'); lastReady = Date.now();
          }
        } catch (e) { if (active.current) setError('Connection setup interrupted: '+errors(e)+'. Retrying…'); }
        finally { polling = false; }
      };
      // Recovery also works when WebSocket subscription is unavailable.
      pollTimer.current = setInterval(recover, 2000);
      let checkingAccess = false;
      accessTimer.current = setInterval(async () => {
        if (checkingAccess) return;
        checkingAccess = true;
        try {
          const { data: stillAllowed, error: accessError } = await withTimeout(supabase.rpc('can_join_live_classroom', {booking_key:booking.id}), 8000);
          if (attempt !== generation.current) return;
          if (accessError) throw accessError;
          if (!stillAllowed) {
            stop(); setAuthorized(false); setCanRecheckAccess(true);
            setError('Classroom access ended. Check your booking before joining again.');
            return;
          }
          if(Date.now()-lastRotation.current>35*60000)networkResume.current?.();
        } catch {
          if (attempt !== generation.current) return;
          stop(); setAuthorized(false); setCanRecheckAccess(true);
          setError('The connection interrupted the booking check. Check your booking to rejoin.');
        } finally { checkingAccess = false; }
      }, 60000);
      await recover();
      if (attempt !== generation.current) return;
      const subscription = supabase.channel('classroom-'+booking.id+'-'+user.id)
        .on('postgres_changes',{ event:'INSERT',schema:'public',table:'classroom_signals',filter:'booking_id=eq.'+booking.id },event=>{ enqueue(event.new); })
        .subscribe(state => {
          if (active.current && state==='SUBSCRIBED') recover();
        });
      channel.current = subscription;
    } catch (e) { if (attempt === generation.current) { stop(); setError(callMediaError(e)); } }
    finally { if (attempt === generation.current) { joining.current = false; setConnecting(false); } }
  };

  const leave = () => { send('leave').catch(()=>{}); stop(); };
  const returnToJoinOptions = () => {
    focusJoinOptions.current = true;
    leave();
    setError('');
    setStatus('Choose how to rejoin your classroom.');
  };
  const switchToLowData = () => {
    // If the microphone was muted or never granted, do not turn it on during a switch.
    const speaking = localStream.current?.getAudioTracks().some(track => track.enabled && track.readyState === 'live');
    leave();
    void join(speaking ? 'audioSlides' : 'listenSlides');
  };
  const toggleMic = () => { const track=localStream.current?.getAudioTracks()[0]; if (track) { track.enabled=!track.enabled; setMuted(!track.enabled); } };
  const toggleCamera = () => { const track=localStream.current?.getVideoTracks()[0]; if (track) { track.enabled=!track.enabled; setCameraOff(!track.enabled); } };
  const stopSharing = async () => {
    const stream = screenStream.current;
    screenStream.current = null;
    stream?.getTracks().forEach(track => track.stop());
    const sender = peer.current?.getSenders().find(s=>s.track?.kind==='video');
    const original = localStream.current?.getVideoTracks()[0];
    if (sender && original) await sender.replaceTrack(original).catch(()=>{});
    setSharing(false);
  };
  const shareScreen = async () => {
    if (!peer.current || !localStream.current) return;
    if (screenStream.current) { await stopSharing(); return; }
    if (!canShare) return;
    setError('');
    try {
      const attempt = generation.current;
      const stream = await navigator.mediaDevices.getDisplayMedia({ video:true });
      if (!active.current || attempt !== generation.current) { stream.getTracks().forEach(track=>track.stop()); return; }
      screenStream.current = stream;
      const track = stream.getVideoTracks()[0];
      const sender = peer.current.getSenders().find(s=>s.track?.kind==='video');
      if (!sender) throw new Error('Video track is unavailable.');
      await sender.replaceTrack(track);
      setSharing(true);
      track.onended = stopSharing;
    } catch (e) { await stopSharing(); if(e.name==='NotSupportedError')setCanShare(false);else if(!['NotAllowedError','AbortError'].includes(e.name))setError(errors(e)); }
  };

  return <main className="studio-page">
    <header className="studio-page-header">
      <div><Link to={role === 'tutor' || TUTOR_ROLES.includes(user?.role) ? '/tutor-dashboard/bookings' : '/bookings'} className="studio-back"><ArrowLeft size={16} aria-hidden="true"/> Back to bookings</Link><span className="studio-eyebrow">Your learning space</span><h1>SmartBridge Live</h1><p>{booking ? booking.subject+' · '+booking.date+' · '+booking.time+' (SAST)' : 'Private booked tutoring classroom'}</p></div>
      <span className="studio-badge"><ShieldCheck size={16} aria-hidden="true"/> Booking-protected · No recording</span>
    </header>
    <CallWorkspace title="Your classroom" subtitle={booking?.is_intro?'Free introductory session · One-to-one learning':'One-to-one learning · Your tutor, your pace'} joined={joined}>
      <div className="studio-content">
        {error&&<div role="alert" className="studio-alert">{error}</div>}
        <p role="status" className="studio-status"><ShieldCheck size={18} aria-hidden="true"/>{status}</p>
        {!joined && offline && <p className="studio-status" role="status">Your device is offline. Reconnect to Wi-Fi or mobile data to join.</p>}
        {canRecheckAccess && <CallButton icon={RefreshCw} disabled={offline} onClick={() => setAccessRevision(value => value + 1)}>Check booking again</CallButton>}
        {joined && (offline || (!mediaConnected && slowConnection)) && <section className="studio-status studio-recovery" aria-labelledby="classroom-recovery-title">
          <div><h3 id="classroom-recovery-title" className="font-semibold">{offline ? 'Your device is offline' : 'The call is taking longer to connect'}</h3>
          <p>{offline ? 'Reconnect to Wi-Fi or mobile data before trying again.' : 'Try rejoining or using audio and slides to reduce data use.'}</p></div>
          <div className="flex flex-wrap gap-2">
            <CallButton icon={RefreshCw} onClick={returnToJoinOptions}>Back to join options</CallButton>
            {!isLowData && <CallButton icon={Presentation} disabled={offline} onClick={switchToLowData}>Switch to audio and slides</CallButton>}
          </div>
        </section>}
        {!joined&&<div className="studio-join"><span className="studio-eyebrow">Make yourself comfortable</span><h3 ref={rejoinHeading} tabIndex={-1}>Ready to learn together?</h3><p>Choose the way you want to join. For a lighter connection on mobile data, use audio and slides.</p>
          <CallButton icon={Video} variant="primary" disabled={!authorized||connecting||offline} onClick={()=>join()}>{connecting?'Connecting…':'Join classroom'}</CallButton>
          {connecting && <CallButton onClick={returnToJoinOptions}>Cancel joining</CallButton>}
          <div className="studio-join-options">
            <CallButton icon={Mic} disabled={!authorized||connecting||offline} onClick={()=>join('audio')} aria-label="Join classroom with microphone only"><span>Microphone only<small>Speak with your camera off.</small></span></CallButton>
            <CallButton icon={Headphones} disabled={!authorized||connecting||offline} onClick={()=>join('listen')} aria-label="Join classroom to watch and listen"><span>Watch and listen<small>No camera or microphone permission.</small></span></CallButton>
            <CallButton icon={Presentation} disabled={!authorized||connecting||offline} onClick={()=>join('audioSlides')} aria-label="Join classroom with audio and slides only"><span>Audio and slides<small>Skip incoming video to save data.</small></span></CallButton>
          </div>
        </div>}
        {joined&&<div className="flex justify-end"><CallButton aria-pressed={compactVideos} onClick={()=>setCompactVideos(value=>!value)}>{compactVideos?'Show full videos':'Compact videos'}</CallButton></div>}
        <div className={`studio-video-grid studio-video-grid--classroom ${compactVideos?'is-compact':''}`}>
          <div className="studio-tile">
            <video ref={remoteVideo} autoPlay playsInline aria-label="Other participant video"/>
            {!joined&&<VideoPlaceholder name={role==='tutor'?'Your learner':'Your tutor'} note="Your session starts here"/>}
            <div className="studio-tile-footer"><span>{role==='tutor'?'Your learner':'Your tutor'}</span><small>Private classroom</small></div>
          </div>
          <div className="studio-tile">
            <video ref={localVideo} autoPlay playsInline muted aria-label="Your camera preview"/>
            {(!joined||cameraOff)&&<VideoPlaceholder name={user?.full_name||'You'} note={!joined?'Camera starts when you join':'Camera is off'}/>}
            <div className="studio-tile-footer"><span>You · {role}</span><small>{muted?'Microphone off':'Your space'}</small></div>
          </div>
        </div>
        {joined&&playbackBlocked&&<CallButton icon={Headphones} variant="primary" onClick={()=>remoteVideo.current?.play().then(()=>setPlaybackBlocked(false)).catch(()=>{})}>Play classroom audio and video</CallButton>}
        {joined&&<Suspense fallback={<p className="studio-note" role="status">Loading slide controls…</p>}><SlidePresentation transport={transport} received={received} canPresent={role==='tutor'}/></Suspense>}
        {joined&&<CallChat chat={chat} userId={user?.id} participants={[{user_id:booking.tutor_id,full_name:'Tutor'},{user_id:booking.student_id,full_name:'Learner'}]}/>}
        <CallNetworkControls quality={quality} onQuality={setQuality} relayOnly={relayOnly} onRelayOnly={setRelayOnly} joined={joined||connecting} network={network} route={route}/>
        {joined&&!canShare&&<p className="studio-note">Screen sharing is unavailable in this browser. Audio, video and viewing shared screens are still available.</p>}
      </div>
      {joined&&<div className="studio-dock" role="group" aria-label="Classroom controls">
        <CallButton icon={muted?MicOff:Mic} aria-pressed={muted} disabled={!localStream.current?.getAudioTracks().length} onClick={toggleMic}>{muted?'Unmute':'Mute'}</CallButton>
        <CallButton icon={cameraOff?CameraOff:Camera} aria-pressed={cameraOff} disabled={!localStream.current?.getVideoTracks().length} onClick={toggleCamera}>{cameraOff?'Camera on':'Camera off'}</CallButton>
        {canShare&&!!localStream.current?.getVideoTracks().length&&<CallButton icon={MonitorUp} aria-pressed={sharing} onClick={shareScreen}>{sharing?'Stop sharing':'Share screen'}</CallButton>}
        <CallButton icon={PhoneOff} variant="danger" onClick={leave}>Leave</CallButton>
        <CallButton icon={RefreshCw} variant="quiet" onClick={()=>{leave();setStatus('Ready to reconnect');}}>Reset</CallButton>
      </div>}
    </CallWorkspace>
    <div className="studio-support-grid">
      <div><h2>Safety and privacy</h2><p>Only the booked tutor and learner can enter. Do not share personal contact details or move lessons outside SmartBridge without guardian approval. The call is not recorded. If you feel unsafe, leave immediately and report the incident to SmartBridge support.</p></div>
      <div><h2>Made for your connection</h2><p>Calls try direct encrypted connections and can fall back to an authenticated relay. Data saver and audio-and-slides modes reduce mobile data use. School network administrators may still need to permit calling traffic.</p></div>
    </div>
  </main>;
}
