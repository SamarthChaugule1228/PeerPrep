import { useCallback, useEffect, useRef, useState } from 'react';

export default function useInterviewVoice({ onAnswer, onError, handsFree = false }) {
  const [enabled, setEnabled] = useState(false);
  const [phase, setPhase] = useState('idle');
  const [transcript, setTranscript] = useState('');
  const silence = useRef(null);
  const restart = useRef(null);
  const accumulated = useRef('');
  const enabledRef = useRef(false);
  const recognitionRef = useRef(null);
  const pendingListenRef = useRef(false);
  const utteranceRef = useRef(null);
  const callbacks = useRef({ onAnswer, onError });
  callbacks.current = { onAnswer, onError };
  const supported = typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition) && Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);

  const stopListening = useCallback((discard = false) => {
    clearTimeout(silence.current);
    clearTimeout(restart.current);
    if (discard) accumulated.current = '';
    const recognition = recognitionRef.current;
    if (!recognition) return;
    recognition.discardAnswer = discard;
    try { discard ? recognition.abort() : recognition.stop(); } catch (_) { /* The browser may have already stopped recognition. */ }
  }, []);

  const disable = useCallback(() => {
    clearTimeout(restart.current); clearTimeout(silence.current);
    enabledRef.current = false;
    pendingListenRef.current = false;
    setEnabled(false);
    stopListening(true);
    if (utteranceRef.current) {
      utteranceRef.current.onend = null;
      utteranceRef.current.onerror = null;
      window.speechSynthesis.cancel();
      utteranceRef.current = null;
    }
    setTranscript('');
    setPhase('idle');
  }, [stopListening]);

  const interrupt = useCallback(() => {
    pendingListenRef.current = false;
    stopListening(true);
    if (utteranceRef.current) {
      utteranceRef.current.onend = null;
      utteranceRef.current.onerror = null;
      window.speechSynthesis.cancel();
      utteranceRef.current = null;
    }
    setTranscript('');
    setPhase('idle');
  }, [stopListening]);

  const listen = useCallback(() => {
    if (!enabledRef.current) return;
    if (recognitionRef.current) { pendingListenRef.current = true; return; }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return;
    const recognition = new Recognition();
    recognitionRef.current = recognition;
    recognition.lang = 'en-US';
    recognition.continuous = handsFree;
    recognition.interimResults = true;
    let finalText = '';
    let interimText = '';
    let failed = false;
    recognition.onstart = () => { if (enabledRef.current) setPhase('listening'); };
    const words = () => [accumulated.current, finalText.trim(), interimText.trim()].filter(Boolean).join(' ');
    const arm = () => {
      clearTimeout(silence.current);
      if (!words()) return;
      silence.current = setTimeout(() => {
        if (!enabledRef.current || recognition.discardAnswer) return;
        const answer = words();
        stopListening(true);
        setPhase('idle');
        callbacks.current.onAnswer(answer.slice(0, 4000));
      }, 5000);
    };
    if (handsFree) {
      recognition.onspeechstart = () => clearTimeout(silence.current);
      recognition.onspeechend = arm;
    }
    recognition.onresult = event => {
      if (recognition.discardAnswer || recognition !== recognitionRef.current) return;
      finalText = ''; interimText = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const text = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) finalText += text + ' '; else interimText += text + ' ';
      }
      if (handsFree) { arm(); return; }
      setTranscript(`${finalText} ${interimText}`.trim().slice(0, 4000));
    };
    recognition.onerror = event => {
      if (handsFree && event.error === 'no-speech') return;
      failed = true;
      if (handsFree && !recognition.discardAnswer) {
        clearTimeout(silence.current);
        accumulated.current = '';
        callbacks.current.onError(event.error === 'not-allowed' ? 'Microphone access denied. Allow access and retry.' : 'Speech recognition stopped. Check your microphone and retry.');
        return;
      }
      if (recognition.discardAnswer || !enabledRef.current) return;
      const message = event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? 'Microphone access was denied. Allow access in your browser, or use text chat.'
        : event.error === 'no-speech' ? 'No speech was detected. Try again or type your answer.'
          : 'Speech recognition stopped. Try again or type your answer.';
      callbacks.current.onError(message, `${finalText} ${interimText}`.trim());
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      if (pendingListenRef.current && enabledRef.current) { pendingListenRef.current = false; listen(); return; }
      if (!enabledRef.current || recognition.discardAnswer) return;
      setPhase('idle');
      if (handsFree) {
        if (!failed) {
          accumulated.current = words();
          finalText = ''; interimText = '';
          setPhase('listening');
          restart.current = setTimeout(listen, 150);
        }
        return;
      }
      const answer = finalText.trim();
      if (!failed && answer) {
        setTranscript('');
        callbacks.current.onAnswer(answer.slice(0, 4000));
      } else if (!failed) {
        callbacks.current.onError('No complete answer was recognized. Try again or type your answer.', interimText.trim());
      }
    };
    try { setTranscript(''); setPhase('starting'); recognition.start(); }
    catch (_) { clearTimeout(silence.current); recognitionRef.current = null; setPhase('idle'); callbacks.current.onError('Could not start the microphone. Check browser permissions.'); }
  }, [handsFree, stopListening]);

  const speak = useCallback((text) => {
    if (!enabledRef.current || !text) return;
    stopListening(true);
    if (utteranceRef.current) {
      utteranceRef.current.onend = null;
      utteranceRef.current.onerror = null;
      window.speechSynthesis.cancel();
    }
    const utterance = new window.SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utteranceRef.current = utterance;
    utterance.onstart = () => { if (enabledRef.current) setPhase('speaking'); };
    utterance.onend = () => {
      if (utteranceRef.current !== utterance) return;
      utteranceRef.current = null;
      if (enabledRef.current) { setPhase('idle'); listen(); }
    };
    utterance.onerror = () => {
      if (utteranceRef.current !== utterance || !enabledRef.current) return;
      utteranceRef.current = null; setPhase('idle');
      callbacks.current.onError('Could not play the question. Try replaying it.');
    };
    setPhase('speaking');
    window.speechSynthesis.speak(utterance);
  }, [listen, stopListening]);

  const enable = useCallback(() => {
    if (!supported) { callbacks.current.onError('Voice mode is not supported in this browser. Try Chrome or Edge.'); return false; }
    enabledRef.current = true;
    setEnabled(true);
    return true;
  }, [supported]);

  useEffect(() => () => {
    clearTimeout(restart.current); clearTimeout(silence.current);
    enabledRef.current = false;
    pendingListenRef.current = false;
    const recognition = recognitionRef.current;
    if (recognition) { recognition.discardAnswer = true; recognition.onend = null; recognition.onerror = null; recognition.onresult = null; try { recognition.abort(); } catch (_) { /* Already stopped. */ } }
    if (utteranceRef.current) { utteranceRef.current.onend = null; utteranceRef.current.onerror = null; window.speechSynthesis.cancel(); utteranceRef.current = null; }
  }, []);
  return { supported, enabled, phase, transcript, enable, disable, interrupt, speak, listen, stopListening };
}
