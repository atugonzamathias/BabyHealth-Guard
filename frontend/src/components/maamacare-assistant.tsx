"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { CloseCircle, Messages3, Microphone2, Send2, VolumeHigh } from "iconsax-reactjs";
import languageCatalog from "@/data/maamacare_languages.json";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";

type LanguageKey = keyof typeof languageCatalog;
type LanguageData = (typeof languageCatalog)[LanguageKey];

type Message = {
  id: number;
  sender: "mother" | "assistant";
  text: string;
};

type SpeechResultEvent = {
  results: ArrayLike<ArrayLike<{ transcript: string }>>;
};

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

const LANGUAGE_OPTIONS = Object.entries(languageCatalog) as [
  LanguageKey,
  LanguageData,
][];

function getResponse(text: string, language: LanguageData): string {
  const query = text.toLocaleLowerCase();
  for (const intent of Object.values(language.intents)) {
    if (intent.keywords.some((keyword) => query.includes(keyword.toLocaleLowerCase()))) {
      return intent.response;
    }
  }
  return language.default;
}

function createGreeting(language: LanguageData, id: number): Message {
  return { id, sender: "assistant", text: language.greeting };
}

export function MaamaCareAssistant({ embedded = false }: { embedded?: boolean }) {
  const [isOpen, setIsOpen] = useState(embedded);
  const [languageKey, setLanguageKey] = useState<LanguageKey>("luganda");
  const [messages, setMessages] = useState<Message[]>(() => [
    createGreeting(languageCatalog.luganda, 0),
  ]);
  const [draft, setDraft] = useState("");
  const [audioNotice, setAudioNotice] = useState("");
  const messageListRef = useRef<HTMLDivElement>(null);
  const speechRecognition = useRef<SpeechRecognitionLike | null>(null);
  const nextMessageId = useRef(1);
  const language = languageCatalog[languageKey];

  useEffect(() => {
    messageListRef.current?.scrollTo({
      top: messageListRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  function changeLanguage(nextLanguage: LanguageKey) {
    setLanguageKey(nextLanguage);
    setMessages([
      createGreeting(languageCatalog[nextLanguage], nextMessageId.current++),
    ]);
    setAudioNotice("");
  }

  function submitMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    setMessages((current) => [
      ...current,
      { id: nextMessageId.current++, sender: "mother", text: trimmed },
      {
        id: nextMessageId.current++,
        sender: "assistant",
        text: getResponse(trimmed, language),
      },
    ]);
    setDraft("");
    setAudioNotice("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitMessage(draft);
  }

  function speak(text: string) {
    if (!("speechSynthesis" in window)) {
      setAudioNotice("Audio playback is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.replace(/[⚠️👶🥗🏥🤱🚨]/gu, ""));
    utterance.lang = languageKey === "swahili" ? "sw-KE" : "en-UG";
    utterance.rate = 0.93;
    window.speechSynthesis.speak(utterance);
    setAudioNotice("");
  }

  function startVoiceInput() {
    const speechWindow = window as SpeechRecognitionWindow;
    const Recognition =
      speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setAudioNotice("Voice input is not supported in this browser.");
      return;
    }

    speechRecognition.current?.stop();
    const recognition = new Recognition();
    recognition.lang = "en-UG";
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript?.trim();
      speechRecognition.current = null;
      if (transcript) submitMessage(transcript);
      else setAudioNotice("No speech was recognized. Please try again.");
    };
    recognition.onerror = () => {
      speechRecognition.current = null;
      setAudioNotice("Could not recognize speech. Check microphone access or type instead.");
    };
    speechRecognition.current = recognition;
    setAudioNotice("Listening in English…");
    try {
      recognition.start();
    } catch {
      speechRecognition.current = null;
      setAudioNotice("Could not start voice input. Please type your question.");
    }
  }

  function closeAssistant() {
    setIsOpen(false);
    speechRecognition.current?.stop();
    speechRecognition.current = null;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }

  const assistantBody = (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-[var(--border)] bg-gradient-to-r from-[var(--palette-primary)] to-[color-mix(in_oklch,var(--palette-primary)_72%,var(--palette-accent))] px-5 py-4 text-white">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
            <Messages3 size={20} variant="Bulk" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold">MaamaCare Assistant</h2>
            <p className="text-xs text-white/80">Scripted maternal health information</p>
          </div>
        </div>
        {!embedded && (
          <button
            aria-label="Close assistant"
            className="rounded-lg p-1.5 text-white/85 transition hover:bg-white/15 hover:text-white cursor-pointer"
            onClick={closeAssistant}
            type="button"
          >
            <CloseCircle size={20} />
          </button>
        )}
      </header>

      <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--muted)] px-4 py-2.5 text-sm">
        <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
          Language
        </span>
        <Select
          aria-label="Assistant language"
          className="h-9 max-w-[65%]"
          onChange={(event) => changeLanguage(event.target.value as LanguageKey)}
          value={languageKey}
        >
          {LANGUAGE_OPTIONS.map(([key, option]) => (
            <option key={key} value={key}>
              {option.name}
            </option>
          ))}
        </Select>
      </div>

      <div
        aria-live="polite"
        className="flex-1 space-y-3 overflow-y-auto bg-[var(--background)] p-4"
        ref={messageListRef}
      >
        {messages.map((message) => (
          <article
            className={`max-w-[90%] rounded-2xl p-3.5 text-sm leading-6 ${
              message.sender === "mother"
                ? "ml-auto rounded-tr-sm bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[var(--shadow-xs)]"
                : "rounded-tl-sm border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] shadow-[var(--shadow-xs)]"
            }`}
            key={message.id}
          >
            {message.sender === "assistant" && (
              <Badge variant="default" className="mb-2 text-[10px]">
                {language.name}
              </Badge>
            )}
            <p className="whitespace-pre-wrap">{message.text}</p>
            {message.sender === "assistant" && (
              <button
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                onClick={() => speak(message.text)}
                type="button"
              >
                <VolumeHigh size={14} variant="Bulk" /> Listen
              </button>
            )}
          </article>
        ))}
      </div>

      <div className="border-t border-[var(--border)] bg-[var(--card)]">
        <p className="px-4 pt-3 text-xs leading-5 text-[var(--warning)]">
          General health information only, not clinical diagnosis. In emergencies, call{" "}
          <a className="font-bold underline" href="tel:112">
            112
          </a>
          .
        </p>
        <div className="flex gap-2 overflow-x-auto px-4 py-3">
          {language.quickChips.map((chip) => (
            <button
              className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--muted)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] transition hover:border-[var(--primary)] hover:text-[var(--primary)] cursor-pointer"
              key={chip}
              onClick={() => submitMessage(chip)}
              type="button"
            >
              {chip}
            </button>
          ))}
        </div>
        {audioNotice && (
          <p role="status" className="px-4 pb-2 text-xs text-[var(--muted-foreground)]">
            {audioNotice}
          </p>
        )}
        <form className="flex gap-2 p-4 pt-0" onSubmit={handleSubmit}>
          <Input
            aria-label="Ask MaamaCare a question"
            className="flex-1"
            onChange={(event) => setDraft(event.target.value)}
            placeholder={language.placeholder}
            value={draft}
          />
          <Button
            aria-label="Ask by voice in English"
            onClick={startVoiceInput}
            size="icon"
            title="Speak a question in English"
            type="button"
            variant="outline"
          >
            <Microphone2 size={18} variant="Bulk" />
          </Button>
          <Button disabled={!draft.trim()} type="submit">
            <Send2 size={16} variant="Bold" />
            Send
          </Button>
        </form>
      </div>
    </div>
  );

  if (embedded) {
    return (
      <section
        aria-label="MaamaCare assistant"
        className="flex min-h-[650px] w-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-sm)]"
      >
        {assistantBody}
      </section>
    );
  }

  return (
    <>
      <Button
        aria-label="Open MaamaCare assistant"
        className="fixed bottom-5 right-5 z-40 rounded-full px-5 py-3 shadow-[var(--shadow-md)]"
        onClick={() => setIsOpen(true)}
        size="lg"
        type="button"
      >
        <Messages3 size={18} variant="Bulk" />
        MaamaCare
      </Button>

      <Sheet
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) closeAssistant();
          else setIsOpen(true);
        }}
      >
        <SheetContent hideClose className="max-w-md p-0" side="right">
          <SheetTitle className="sr-only">MaamaCare Assistant</SheetTitle>
          {assistantBody}
        </SheetContent>
      </Sheet>
    </>
  );
}
