type SpeechRecognitionConstructor = new () => SpeechRecognition;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null;
  }

  const candidate =
    window.SpeechRecognition ??
    (window as Window & { webkitSpeechRecognition?: SpeechRecognitionConstructor }).webkitSpeechRecognition;

  return candidate ?? null;
}

export interface LiveSpeechHintController {
  supported: boolean;
  start: () => void;
  stop: () => void;
  getInterimText: () => string;
}

export function createLiveSpeechHint(): LiveSpeechHintController {
  const Recognition = getSpeechRecognitionConstructor();
  if (!Recognition) {
    return {
      supported: false,
      start: () => undefined,
      stop: () => undefined,
      getInterimText: () => ""
    };
  }

  let recognition: SpeechRecognition | null = null;
  let interimText = "";
  let disabled = false;

  const reset = () => {
    interimText = "";
  };

  return {
    supported: true,
    start: () => {
      if (disabled) {
        return;
      }

      reset();
      recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognition.onresult = (event) => {
        let latestInterim = "";
        let latestFinal = "";

        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          const transcript = result?.[0]?.transcript ?? "";
          if (!transcript) {
            continue;
          }

          if (result.isFinal) {
            latestFinal += transcript;
          } else {
            latestInterim += transcript;
          }
        }

        interimText = `${latestFinal}${latestInterim}`.trim();
      };

      recognition.onerror = () => {
        disabled = true;
        recognition?.stop();
        recognition = null;
        reset();
      };

      recognition.onend = () => {
        if (!disabled && recognition) {
          try {
            recognition.start();
          } catch {
            disabled = true;
            recognition = null;
            reset();
          }
        }
      };

      try {
        recognition.start();
      } catch {
        disabled = true;
        recognition = null;
        reset();
      }
    },
    stop: () => {
      recognition?.stop();
      recognition = null;
      reset();
    },
    getInterimText: () => interimText
  };
}
