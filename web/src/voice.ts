import { useEffect, useRef, useState } from 'react';

// The part of the browser's speech recognition that is used here. TypeScript does not know it yet.
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start: () => void;
  abort: () => void;
}
type RecognitionClass = new () => Recognition;

const browser = window as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
const SpeechRecognition = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

export const canListen = SpeechRecognition !== undefined; // Firefox, for example, cannot

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in the browser settings, or type your question.',
  'no-speech': 'I did not hear anything. Tap the microphone and try again.',
  'audio-capture': 'No microphone found. You can type your question.',
};

// Listens for one spoken question. `heard` shows the words while the fan is still speaking.
export function useVoiceQuestion(onQuestion: (question: string) => void) {
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState('');
  const [problem, setProblem] = useState('');
  const current = useRef<Recognition | null>(null);

  // Leaving the tab must switch off the microphone and the voice.
  useEffect(
    () => () => {
      current.current?.abort();
      stopSpeaking();
    },
    [],
  );

  function start() {
    if (!SpeechRecognition) return;
    stopSpeaking(); // otherwise the microphone hears the last answer
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    recognition.onresult = ({ results }) => {
      const parts = Array.from(results);
      const text = parts.map((part) => part[0]!.transcript).join('');
      setHeard(text);
      if (parts.every((part) => part.isFinal)) onQuestion(text);
    };
    recognition.onerror = ({ error }) => {
      if (error !== 'aborted') setProblem(PROBLEMS[error] ?? 'Voice input did not work. You can type your question.');
    };
    recognition.onend = () => {
      setListening(false);
      setHeard('');
    };
    current.current = recognition;
    setProblem('');
    setListening(true);
    recognition.start();
  }

  return { listening, heard, problem, start, stop: () => current.current?.abort() };
}

export function speak(text: string): void {
  if (!('speechSynthesis' in window)) return;
  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-IN';
  speechSynthesis.speak(utterance);
}

function stopSpeaking(): void {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
