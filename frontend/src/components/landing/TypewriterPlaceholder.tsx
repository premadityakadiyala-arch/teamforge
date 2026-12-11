import { useEffect, useRef, useState } from 'react';

interface TypewriterPlaceholderProps {
  examples: string[];
  intervalMs?: number;
  // onStop?: () => void; // Reserved for future use
}

/**
 * Types out placeholder text cycling through examples with a blinking cursor.
 * Stops cycling when user focuses or types.
 */
export function TypewriterPlaceholder({
  examples,
  intervalMs = 3000,
  // onStop, // Reserved for future use
}: TypewriterPlaceholderProps) {
  const [text, setText] = useState('');
  const [exampleIndex, setExampleIndex] = useState(0);
  const [showCursor, setShowCursor] = useState(true);
  const timeoutRef = useRef<number>();
  const cursorIntervalRef = useRef<number>();
  const stoppedRef = useRef(false);

  // Blinking cursor
  useEffect(() => {
    cursorIntervalRef.current = window.setInterval(() => {
      setShowCursor((prev: boolean) => !prev);
    }, 530);

    return () => {
      if (cursorIntervalRef.current) clearInterval(cursorIntervalRef.current);
    };
  }, []);

  const typeText = (targetText: string, speed = 40) => {
    if (stoppedRef.current) return;

    let charIndex = 0;
    const typeChar = () => {
      if (stoppedRef.current) return;
      if (charIndex <= targetText.length) {
        setText(targetText.slice(0, charIndex));
        charIndex++;
        timeoutRef.current = window.setTimeout(typeChar, speed);
      } else {
        // Pause at end, then delete
        timeoutRef.current = window.setTimeout(() => deleteText(targetText), intervalMs);
      }
    };
    typeChar();
  };

  const deleteText = (currentText: string, speed = 25) => {
    if (stoppedRef.current) return;

    let charIndex = currentText.length;
    const deleteChar = () => {
      if (stoppedRef.current) return;
      if (charIndex >= 0) {
        setText(currentText.slice(0, charIndex));
        charIndex--;
        timeoutRef.current = window.setTimeout(deleteChar, speed);
      } else {
        // Move to next example
        setExampleIndex((prev) => (prev + 1) % examples.length);
      }
    };
    deleteChar();
  };

  // const stop = () => {
  //   if (stoppedRef.current) return;
  //   stoppedRef.current = true;
  //   if (timeoutRef.current) clearTimeout(timeoutRef.current);
  //   if (cursorIntervalRef.current) clearInterval(cursorIntervalRef.current);
  //   setShowCursor(false);
  //   onStop?.();
  // };

  // Start typing cycle
  useEffect(() => {
    if (examples.length === 0) return;

    const startCycle = () => {
      if (stoppedRef.current) return;
      typeText(examples[exampleIndex]);
    };

    timeoutRef.current = window.setTimeout(startCycle, 500);

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [exampleIndex, examples]);

  // Watch for exampleIndex change to type next
  useEffect(() => {
    if (stoppedRef.current) return;
    if (text === '' && exampleIndex < examples.length) {
      typeText(examples[exampleIndex]);
    }
  }, [exampleIndex, text, examples]);

  return (
    <span
      style={{
        color: 'var(--fg-subtle)',
        fontSize: 'var(--text-base)',
        fontFamily: 'var(--font-ui)',
      }}
    >
      {text}
      {showCursor && <span style={{ animation: 'none' }}>▌</span>}
    </span>
  );
}

// Export a hook version for more control
export function useTypewriter(examples: string[], intervalMs = 3000) {
  const [text, setText] = useState('');
  const [stopped, setStopped] = useState(false);

  const stop = () => setStopped(true);

  // Store for potential future use
  const _examplesRef = useRef(examples);
  const _intervalMsRef = useRef(intervalMs);

  return { text, stop, setText, stopped, _examplesRef, _intervalMsRef };
}