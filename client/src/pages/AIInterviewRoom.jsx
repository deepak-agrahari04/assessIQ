import { useState, useEffect, useRef } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";

import { serverUrl } from "../utils/api.js";

const API = `${serverUrl}/api/ai-interview`;
const MAX_TAB_SWITCHES = 3;

// ─── TTS helper ───────────────────────────────────────────────────────────────
function speakText(text, muted, lang, onEnd) {
  if (muted || !window.speechSynthesis || !text) {
    onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 0.96;
  utter.pitch = 1;
  utter.lang =
    lang === "Hindi"
      ? "hi-IN"
      : lang === "Spanish"
      ? "es-ES"
      : lang === "French"
      ? "fr-FR"
      : lang === "German"
      ? "de-DE"
      : "en-US";
  const voices = window.speechSynthesis.getVoices();
  const preferred = voices.find(
    (v) => v.name.includes("Google") || v.name.includes("Natural") || v.name.includes("Daniel")
  );
  if (preferred) utter.voice = preferred;
  utter.onend = () => onEnd?.();
  utter.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utter);
}

// ─── AI Avatar ────────────────────────────────────────────────────────────────
function AIAvatar({ speaking, thinking }) {
  return (
    <div className="flex flex-col items-center justify-center h-full">
      <div
        className={`relative w-28 h-28 rounded-full flex items-center justify-center transition-all duration-300 ${
          speaking
            ? "bg-indigo-600 ring-4 ring-indigo-300 ring-offset-2 animate-pulse"
            : thinking
            ? "bg-purple-600 ring-4 ring-purple-200 ring-offset-2"
            : "bg-indigo-500"
        }`}
      >
        <span className="text-5xl">🤖</span>
        {speaking && (
          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex gap-0.5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-1.5 bg-indigo-300 rounded-full animate-bounce"
                style={{ height: `${8 + i * 4}px`, animationDelay: `${i * 0.1}s` }}
              />
            ))}
          </div>
        )}
      </div>
      <p className="text-white mt-5 font-semibold text-lg">AI Interviewer</p>
      <p className="text-indigo-200 text-sm mt-1">
        {speaking ? "Speaking..." : thinking ? "Understanding & Thinking..." : "Listening (Talk naturally or ask to repeat/clarify)"}
      </p>
    </div>
  );
}

export default function AIInterviewRoom() {
  const { token, sessionId } = useParams();

  // Interview state
  const [interview, setInterview] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [totalQuestions, setTotalQuestions] = useState(5);
  const [phase, setPhase] = useState("loading"); // loading|speaking|listening|thinking|ended|disqualified|error
  const [draftAnswer, setDraftAnswer] = useState("");
  const [aiReplyBanner, setAiReplyBanner] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [disqualifyReason, setDisqualifyReason] = useState("");
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [warningBanner, setWarningBanner] = useState("");

  // Fullscreen + Tab Switch state
  const [isFullscreen, setIsFullscreen] = useState(Boolean(document.fullscreenElement));
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const lastTabSwitchRef = useRef(0);
  const sessionClosedRef = useRef(false);

  // Media
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const speakerOnRef = useRef(true);

  // STT refs
  const recognitionRef = useRef(null);
  const finalTranscriptRef = useRef("");
  const lastHeardTextRef = useRef("");
  const silenceTimerRef = useRef(null);
  const maxTimerRef = useRef(null);
  const submittingRef = useRef(false);
  const questionRef = useRef(null);
  const questionIdxRef = useRef(0);
  const interviewRef = useRef(null);
  const [isRecording, setIsRecording] = useState(false);
  const [sttSupported, setSttSupported] = useState(true);
  const responseStartTime = useRef(null);
  const firstSpeechAtRef = useRef(null);
  const phaseRef = useRef("loading");

  // Timer
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef(null);
  const [timeLimit, setTimeLimit] = useState(30 * 60);

  // End interview modal
  const [showEndModal, setShowEndModal] = useState(false);
  const [ending, setEnding] = useState(false);

  useEffect(() => {
    speakerOnRef.current = speakerOn;
  }, [speakerOn]);

  useEffect(() => {
    questionRef.current = currentQuestion;
  }, [currentQuestion]);

  useEffect(() => {
    questionIdxRef.current = questionIndex;
  }, [questionIndex]);

  useEffect(() => {
    interviewRef.current = interview;
  }, [interview]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // ── Setup on mount ────────────────────────────────────────────────────────
  useEffect(() => {
    initMedia();
    timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    fetchInterviewAndFirstQuestion();

    const handleFocusViolation = async (eventType, description) => {
      if (sessionClosedRef.current || phaseRef.current === "loading") return;
      const now = Date.now();
      if (now - lastTabSwitchRef.current < 1200) return;
      lastTabSwitchRef.current = now;

      try {
        const res = await axios.post(`${API}/session/event`, {
          sessionId,
          token,
          type: eventType,
          description,
          questionIndex: questionIdxRef.current,
        });
        const count = res.data?.tabSwitchCount ?? 1;
        setTabSwitchCount(count);

        if (res.data?.disqualified || count > MAX_TAB_SWITCHES) {
          triggerDisqualification(
            res.data?.reason || "Disqualified: Exceeded maximum 3 tab/window focus switches."
          );
        } else {
          showTransparentWarning(
            `${eventType === "window_blur" ? "Window focus lost" : "Tab switch"} warning ${count}/${MAX_TAB_SWITCHES}! On the 4th violation your interview will be disqualified.`
          );
        }
      } catch {
        setTabSwitchCount((c) => {
          const next = c + 1;
          if (next > MAX_TAB_SWITCHES) {
            triggerDisqualification("Disqualified: Maximum 3 tab/window switches exceeded.");
          } else {
            showTransparentWarning(
              `Focus/tab warning ${next}/${MAX_TAB_SWITCHES}! On the 4th violation your interview will be disqualified.`
            );
          }
          return next;
        });
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        handleFocusViolation("tab_switch", "Candidate switched away from interview tab");
      }
    };

    const onWindowBlur = () => {
      // Ignore if tab already hidden (visibilitychange handles it)
      if (!document.hidden) {
        handleFocusViolation("window_blur", "Candidate clicked outside browser window / switched active window");
      }
    };

    const onFullscreen = () => {
      const fs = Boolean(document.fullscreenElement);
      setIsFullscreen(fs);
      if (!fs && !sessionClosedRef.current) {
        logMonitoringEvent("fullscreen_exit", "Candidate exited fullscreen mode");
        showTransparentWarning("Fullscreen exited. Please return to fullscreen to continue.");
      }
    };

    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      showTransparentWarning("Internet connection lost. Waiting to reconnect...");
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onWindowBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const initialSnapTimeout = setTimeout(() => captureAndUploadSnapshot(), 5000);
    const snapInterval = setInterval(() => captureAndUploadSnapshot(), 30000);

    return () => {
      clearTimeout(initialSnapTimeout);
      clearInterval(snapInterval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onWindowBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      cleanup();
    };
  }, []);

  function triggerDisqualification(reason) {
    sessionClosedRef.current = true;
    setDisqualifyReason(reason);
    setShowEndModal(false);
    setPhase("disqualified");
    cleanup();
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }

  function showTransparentWarning(msg) {
    setWarningBanner(msg);
    setTimeout(() => setWarningBanner((cur) => (cur === msg ? "" : cur)), 7000);
  }

  async function initMedia() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;

      const vTrack = stream.getVideoTracks()[0];
      const aTrack = stream.getAudioTracks()[0];
      if (vTrack) {
        vTrack.onended = () => {
          setCamOn(false);
          logMonitoringEvent("camera_disconnect", "Webcam stream disconnected unexpectedly");
          showTransparentWarning("Camera disconnected. Please reconnect your webcam.");
        };
      }
      if (aTrack) {
        aTrack.onended = () => {
          setMicOn(false);
          logMonitoringEvent("mic_disconnect", "Microphone stream disconnected unexpectedly");
          showTransparentWarning("Microphone disconnected. Please reconnect your mic.");
        };
      }
    } catch {
      logMonitoringEvent("camera_off", "Could not access camera/mic in interview room");
    }
  }

  async function captureAndUploadSnapshot() {
    if (sessionClosedRef.current) return;
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !streamRef.current) return;

    if ("FaceDetector" in window) {
      try {
        const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 });
        const faces = await detector.detect(video);
        if (faces.length === 0) {
          logMonitoringEvent("face_absent", "No face detected in frame during periodic check");
        } else if (faces.length > 1) {
          logMonitoringEvent("multiple_faces", `${faces.length} faces detected in camera frame`);
          showTransparentWarning("Multiple people detected in frame. Ensure you are alone.");
        }
      } catch {}
    }

    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      async (blob) => {
        if (!blob || sessionClosedRef.current) return;
        const fd = new FormData();
        fd.append("sessionId", sessionId);
        fd.append("snapshot", blob, `interview_${Date.now()}.jpg`);
        try {
          await axios.post(`${API}/session/snapshot`, fd, {
            headers: { Authorization: `Bearer ${token}` },
          });
        } catch {}
      },
      "image/jpeg",
      0.7
    );
  }

  function stopRecognitionTimers() {
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    if (maxTimerRef.current) clearTimeout(maxTimerRef.current);
  }

  function stopRecording() {
    stopRecognitionTimers();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setIsRecording(false);
  }

  function cleanup() {
    clearInterval(timerRef.current);
    stopRecording();
    if (streamRef.current) streamRef.current.getTracks().forEach((t) => t.stop());
    window.speechSynthesis?.cancel();
  }

  async function logMonitoringEvent(type, description) {
    if (sessionClosedRef.current) return;
    try {
      await axios.post(`${API}/session/event`, {
        sessionId,
        token,
        type,
        description,
        questionIndex: questionIdxRef.current,
      });
    } catch {}
  }

  // ── Fetch Interview Config + First Question ──────────────────────────────
  async function fetchInterviewAndFirstQuestion() {
    try {
      setPhase("thinking");
      const r = await axios.post(`${API}/session/first-question`, { sessionId, token });
      if (r.data.tabSwitchCount !== undefined) {
        setTabSwitchCount(r.data.tabSwitchCount);
      }
      if (r.data.disqualified) {
        triggerDisqualification("Disqualified: Maximum 3 tab switches exceeded.");
        return;
      }
      if (r.data.done) {
        sessionClosedRef.current = true;
        setPhase("ended");
        cleanup();
        return;
      }

      const { question, interview: iv } = r.data;
      setInterview(iv);
      setTotalQuestions(iv.numberOfQuestions);
      setTimeLimit(iv.durationMinutes * 60);
      setCurrentQuestion(question);
      setQuestionIndex(question.questionIndex ?? 0);

      await speakQuestion(
        question.questionText,
        (question.questionIndex ?? 0) === 0,
        iv.language
      );
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Failed to generate first question");
      setPhase("error");
    }
  }

  // ── Speak a question or conversational reply ─────────────────────────────
  async function speakQuestion(text, isFirst = false, lang = interviewRef.current?.language) {
    if (sessionClosedRef.current) return;
    stopRecording();
    setPhase("speaking");
    submittingRef.current = false;
    finalTranscriptRef.current = "";
    lastHeardTextRef.current = "";
    setDraftAnswer("");

    const toSpeak = isFirst
      ? `Welcome to your AI technical interview. You can answer naturally, ask me to repeat or clarify a question anytime, or tell me if you don't know. Let's begin with your first question. ${text}`
      : text;

    speakText(toSpeak, !speakerOnRef.current, lang, () => {
      if (sessionClosedRef.current) return;
      setPhase("listening");
      startRecording(lang);
    });
  }

  function speakReplyAndContinueListening(replyText, lang = interviewRef.current?.language) {
    if (sessionClosedRef.current) return;
    stopRecording();
    setPhase("speaking");
    setAiReplyBanner(replyText);
    submittingRef.current = false;
    finalTranscriptRef.current = "";
    lastHeardTextRef.current = "";
    setDraftAnswer("");

    speakText(replyText, !speakerOnRef.current, lang, () => {
      if (sessionClosedRef.current) return;
      setPhase("listening");
      startRecording(lang);
    });
  }

  // ── Speech Recognition ───────────────────────────────────────────────────
  function startRecording(lang = interviewRef.current?.language) {
    if (sessionClosedRef.current) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    responseStartTime.current = Date.now();
    firstSpeechAtRef.current = null;

    if (!SpeechRecognition) {
      setSttSupported(false);
      setIsRecording(false);
      return;
    }

    stopRecording();
    setSttSupported(true);
    setIsRecording(true);

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang =
      lang === "Hindi"
        ? "hi-IN"
        : lang === "Spanish"
        ? "es-ES"
        : lang === "French"
        ? "fr-FR"
        : lang === "German"
        ? "de-DE"
        : "en-US";
    recognitionRef.current = recognition;

    recognition.onresult = (event) => {
      let finalChunk = "";
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          finalChunk += event.results[i][0].transcript + " ";
        } else {
          interim += event.results[i][0].transcript;
        }
      }
      if (finalChunk) {
        finalTranscriptRef.current = (finalTranscriptRef.current + " " + finalChunk).trim();
      }
      const combined = (finalTranscriptRef.current + " " + interim).trim();
      if (combined.length > 0 && firstSpeechAtRef.current === null) {
        firstSpeechAtRef.current = Date.now();
      }
      lastHeardTextRef.current = combined;
      setDraftAnswer(combined);

      // GPT-style turn detection after 5.5s of silence on ANY meaningful utterance (>= 3 chars)
      clearTimeout(silenceTimerRef.current);
      if (combined.length >= 3) {
        silenceTimerRef.current = setTimeout(() => {
          const textToSend = (finalTranscriptRef.current || lastHeardTextRef.current).trim();
          if (textToSend.length >= 3 && !submittingRef.current && !sessionClosedRef.current) {
            handleConversationalTurn(textToSend, false);
          }
        }, 5500);
      }
    };

    recognition.onerror = (event) => {
      if (event.error === "not-allowed") {
        setSttSupported(false);
        logMonitoringEvent("mic_off", "Speech recognition mic permission denied");
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        logMonitoringEvent("mic_disconnect", `Speech error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      setIsRecording(false);
      // Keep microphone listening in voice-only mode if browser ended STT early due to pause
      if (phaseRef.current === "listening" && !submittingRef.current && !sessionClosedRef.current) {
        setTimeout(() => {
          if (phaseRef.current === "listening" && !submittingRef.current && !sessionClosedRef.current) {
            try {
              recognition.start();
              setIsRecording(true);
            } catch {}
          }
        }, 250);
      }
    };

    // 120 second safety limit per turn
    maxTimerRef.current = setTimeout(() => {
      if (!submittingRef.current && !sessionClosedRef.current) {
        const textToSend = (finalTranscriptRef.current || lastHeardTextRef.current).trim();
        handleConversationalTurn(textToSend, true);
      }
    }, 120000);

    try {
      recognition.start();
    } catch {
      setIsRecording(false);
    }
  }

  function handleRetryAnswer() {
    finalTranscriptRef.current = "";
    lastHeardTextRef.current = "";
    setDraftAnswer("");
    stopRecording();
    startRecording();
  }

  function handleInterruptAI() {
    window.speechSynthesis?.cancel();
    if (!sessionClosedRef.current) {
      setPhase("listening");
      startRecording();
    }
  }

  // ── GPT-Style Conversational Turn ────────────────────────────────────────
  async function handleConversationalTurn(explicitText, forceSubmit = false) {
    const activeQ = questionRef.current;
    const activeIdx = questionIdxRef.current;
    if (submittingRef.current || !activeQ || sessionClosedRef.current) return;

    submittingRef.current = true;
    stopRecording();
    setPhase("thinking");

    const spokenText = (explicitText !== undefined ? explicitText : draftAnswer).trim();
    const timeTaken = responseStartTime.current
      ? Math.floor((Date.now() - responseStartTime.current) / 1000)
      : 0;
    const responseLatencySeconds =
      firstSpeechAtRef.current && responseStartTime.current
        ? Number(((firstSpeechAtRef.current - responseStartTime.current) / 1000).toFixed(1))
        : null;

    try {
      const r = await axios.post(`${API}/session/turn`, {
        sessionId,
        token,
        questionId: activeQ._id,
        currentQuestionIndex: activeIdx,
        utterance: spokenText,
        timeTakenSeconds: timeTaken,
        responseLatencySeconds,
        forceSubmit,
      });

      if (r.data.disqualified) {
        triggerDisqualification("Disqualified: Maximum 3 tab switches exceeded.");
        return;
      }

      const { intent, spokenReply, advance, done, question: nextQ } = r.data;

      // Stay on same question (repeat, clarify, wait)
      if (!advance) {
        speakReplyAndContinueListening(spokenReply, interviewRef.current?.language);
        return;
      }

      // Advance to end of interview
      if (done) {
        setAiReplyBanner(spokenReply || "");
        await handleEndInterview(false, spokenReply);
        return;
      }

      // Advance to next question smoothly (acknowledgment + next question)
      setCurrentQuestion(nextQ);
      setQuestionIndex(nextQ.questionIndex);
      setAiReplyBanner(spokenReply || "");

      const combinedSpeech = spokenReply
        ? `${spokenReply} ${nextQ.questionText}`
        : nextQ.questionText;

      await speakQuestion(combinedSpeech, false, interviewRef.current?.language);
    } catch (err) {
      submittingRef.current = false;
      setErrorMsg("Error processing turn: " + (err.response?.data?.message || err.message));
      setPhase("error");
    }
  }

  // ── End Interview ──────────────────────────────────────────────────────────
  async function handleEndInterview(isManual = true, customPrefix = "") {
    if (ending || sessionClosedRef.current) return;
    setEnding(true);
    sessionClosedRef.current = true;
    setShowEndModal(false);
    stopRecording();
    window.speechSynthesis?.cancel();

    const baseClosing = isManual
      ? "Thank you for taking the time to interview with us today. Your responses will be reviewed shortly. Goodbye!"
      : "We have completed all the interview questions. Thank you for your responses. Goodbye!";
    const closing = customPrefix ? `${customPrefix} ${baseClosing}` : baseClosing;

    speakText(closing, !speakerOnRef.current, interviewRef.current?.language);

    try {
      await axios.post(`${API}/session/end`, { sessionId, token });
      setPhase("ended");
      cleanup();
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch (err) {
      setErrorMsg("Error ending interview: " + (err.response?.data?.message || err.message));
    } finally {
      setEnding(false);
    }
  }

  // ── Media / Speaker / Fullscreen controls ─────────────────────────────────
  function toggleCamera() {
    const videoTrack = streamRef.current?.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.enabled = !videoTrack.enabled;
      setCamOn(videoTrack.enabled);
      if (!videoTrack.enabled) logMonitoringEvent("camera_off", "Candidate turned off camera");
    }
  }

  function toggleMic() {
    const audioTrack = streamRef.current?.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.enabled = !audioTrack.enabled;
      setMicOn(audioTrack.enabled);
      if (!audioTrack.enabled) logMonitoringEvent("mic_off", "Candidate muted microphone");
    }
  }

  function toggleSpeaker() {
    setSpeakerOn((prev) => {
      if (prev) window.speechSynthesis?.cancel();
      return !prev;
    });
  }

  function replayQuestion() {
    if (!currentQuestion?.questionText || sessionClosedRef.current) return;
    stopRecording();
    setPhase("speaking");
    speakText(currentQuestion.questionText, false, interview?.language, () => {
      if (sessionClosedRef.current) return;
      setPhase("listening");
      startRecording(interview?.language);
    });
  }

  function enterFullscreen() {
    document.documentElement.requestFullscreen?.().catch(() => {});
  }

  function formatTime(secs) {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  const remaining = Math.max(0, timeLimit - elapsed);
  const isOverTime = elapsed > timeLimit;

  if (phase === "disqualified") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-950 to-gray-950 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-10 max-w-md text-center shadow-2xl border border-red-200">
          <div className="text-6xl mb-5">🚫</div>
          <h2 className="text-2xl font-bold text-red-700 mb-3">Interview Disqualified</h2>
          <p className="text-gray-700 mb-4 text-sm">
            {disqualifyReason || "Your interview was automatically disqualified because you switched tabs 4 times (maximum 3 tab switches allowed)."}
          </p>
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-5 text-xs text-red-700">
            Tab switches recorded: <strong>{tabSwitchCount}</strong> (Limit: {MAX_TAB_SWITCHES})
          </div>
          <p className="text-xs text-gray-500">
            This session and event log have been recorded for the company recruiter's review.
          </p>
        </div>
      </div>
    );
  }

  if (phase === "ended") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-900 to-purple-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl p-10 max-w-md text-center shadow-2xl">
          <div className="text-6xl mb-5">🎉</div>
          <h2 className="text-2xl font-bold mb-3">Interview Complete!</h2>
          <p className="text-gray-600 mb-5">
            Thank you! Your responses have been recorded and our AI is preparing your detailed performance report for the recruiter.
          </p>
          <div className="bg-indigo-50 rounded-xl p-4 mb-5 text-sm text-indigo-700">
            Duration: {formatTime(elapsed)} · Questions answered: {questionIndex + 1}/{totalQuestions}
          </div>
          <p className="text-xs text-gray-400 italic">
            This AI-conducted interview provides decision-support information. A human recruiter reviews all results before any hiring decision.
          </p>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl p-8 max-w-md text-center">
          <div className="text-5xl mb-4">⚠️</div>
          <h3 className="text-xl font-bold mb-3">Connection or Session Notice</h3>
          <p className="text-gray-600 mb-5">{errorMsg}</p>
          <button onClick={() => handleEndInterview(true)} className="px-6 py-2 bg-red-600 text-white rounded-lg">
            End Interview
          </button>
        </div>
      </div>
    );
  }

  const showFullscreenGate = !isFullscreen && phase !== "loading";

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col relative">
      {/* Mandatory Fullscreen Gate Overlay */}
      {showFullscreenGate && (
        <div className="fixed inset-0 bg-gray-950/90 backdrop-blur-sm z-40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-8 max-w-md w-full text-center shadow-2xl">
            <div className="text-5xl mb-4">⛶</div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Fullscreen Mode Required</h2>
            <p className="text-sm text-gray-600 mb-5">
              This interview runs in fullscreen mode. Also note: switching tabs is limited to <strong>{MAX_TAB_SWITCHES}</strong> warnings — a <strong>4th tab switch</strong> automatically disqualifies the interview.
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={enterFullscreen}
                className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-semibold text-sm"
              >
                Enter Fullscreen to Continue
              </button>
              <button
                onClick={() => setShowEndModal(true)}
                className="w-full py-2 text-xs text-gray-500 hover:text-red-600 font-medium"
              >
                End Interview Instead
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Bar */}
      <div className="bg-gray-800 border-b border-gray-700 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-white font-semibold text-sm">🤖 AI Technical Interview</div>
          <div className={`text-sm font-mono font-bold px-3 py-1 rounded-lg ${isOverTime ? "bg-red-600 text-white" : "bg-gray-700 text-white"}`}>
            ⏱ {formatTime(remaining)}
          </div>
          <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${isOnline ? "bg-emerald-900/60 text-emerald-300" : "bg-red-900/60 text-red-300"}`}>
            {isOnline ? "● Connected" : "● Offline"}
          </span>
          <span
            className={`text-xs px-2.5 py-1 rounded-full font-medium ${
              tabSwitchCount === 0
                ? "bg-gray-700 text-gray-300"
                : tabSwitchCount >= MAX_TAB_SWITCHES
                ? "bg-red-600 text-white animate-pulse"
                : "bg-amber-600/80 text-white"
            }`}
          >
            Tab Switches: {tabSwitchCount}/{MAX_TAB_SWITCHES}
          </span>
        </div>

        {/* Question Progress */}
        <div className="flex items-center gap-2">
          {Array.from({ length: totalQuestions }, (_, i) => (
            <div
              key={i}
              className={`w-6 h-1.5 rounded-full transition-colors ${
                i < questionIndex
                  ? "bg-green-400"
                  : i === questionIndex
                  ? "bg-indigo-400 animate-pulse"
                  : "bg-gray-600"
              }`}
            />
          ))}
          <span className="text-gray-300 text-xs ml-2">Q{questionIndex + 1}/{totalQuestions}</span>
        </div>

        <div className="flex items-center gap-2">
          {!isFullscreen && (
            <button
              onClick={enterFullscreen}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium"
            >
              ⛶ Fullscreen
            </button>
          )}
          <button
            onClick={() => setShowEndModal(true)}
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-medium"
          >
            End Interview
          </button>
        </div>
      </div>

      {/* Warning Banner */}
      {warningBanner && (
        <div className="bg-amber-500/20 border-b border-amber-500/40 px-6 py-2 text-amber-200 text-xs text-center font-medium">
          ⚠️ {warningBanner}
        </div>
      )}

      {/* Main Area */}
      <div className="flex-1 flex flex-col lg:flex-row gap-4 p-5">
        {/* Left: AI + Question + Conversational Response */}
        <div className="flex-1 flex flex-col gap-4">
          {/* AI Avatar */}
          <div className="flex-1 bg-gradient-to-br from-indigo-900 to-purple-900 rounded-2xl flex flex-col items-center justify-center min-h-56 p-6 relative">
            <AIAvatar speaking={phase === "speaking"} thinking={phase === "thinking" || phase === "loading"} />
            {phase === "speaking" && (
              <button
                onClick={handleInterruptAI}
                className="mt-4 px-4 py-1.5 bg-white/15 hover:bg-white/25 text-white border border-white/25 rounded-full text-xs font-medium"
              >
                ✋ Interrupt &amp; Speak Now
              </button>
            )}
          </div>

          {/* Conversational AI Reply Bubble (Clarification / Repeat / Transition) */}
          {aiReplyBanner && (
            <div className="bg-indigo-950/70 border border-indigo-700/60 rounded-xl px-4 py-2.5 text-indigo-100 text-sm">
              <span className="text-xs font-semibold text-indigo-300 mr-2">AI Interviewer:</span>
              {aiReplyBanner}
            </div>
          )}

          {/* Current Question */}
          <div className="bg-gray-800 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xs bg-indigo-600 text-white px-2.5 py-0.5 rounded-full font-medium">
                  Question {questionIndex + 1}
                </span>
                {currentQuestion?.questionType === "FollowUp" && (
                  <span className="text-xs bg-purple-600 text-white px-2.5 py-0.5 rounded-full">Follow-up</span>
                )}
                {currentQuestion?.topic && (
                  <span className="text-xs bg-gray-700 text-gray-200 px-2.5 py-0.5 rounded-full">{currentQuestion.topic}</span>
                )}
              </div>
              {currentQuestion && (
                <button
                  onClick={replayQuestion}
                  className="text-xs text-indigo-300 hover:text-indigo-200 font-medium"
                >
                  🔊 Replay Question
                </button>
              )}
            </div>
            <p className="text-white text-lg leading-relaxed">
              {currentQuestion?.questionText || "Preparing your first question..."}
            </p>
          </div>

          {/* Candidate Voice-Only Live Transcript (No Text Input Allowed) */}
          <div className="bg-gray-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                {phase === "listening" && isRecording && (
                  <>
                    <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                    <span className="text-red-400 text-xs font-medium">
                      🎤 Voice-Only Mode — speak your answer, ask to repeat/clarify, or say "I don't know"
                    </span>
                  </>
                )}
                {phase === "listening" && !isRecording && (
                  <span className="text-amber-300 text-xs font-medium">
                    {sttSupported
                      ? "Microphone paused — tap 'Resume Voice' to answer by voice"
                      : "⚠️ Voice-only interview requires Speech Recognition (please use Chrome or Edge with microphone enabled)"}
                  </span>
                )}
                {phase === "speaking" && (
                  <span className="text-indigo-300 text-xs font-medium">🔊 AI interviewer is speaking...</span>
                )}
                {phase === "thinking" && (
                  <span className="text-purple-300 text-xs font-medium">⏳ Understanding your spoken response...</span>
                )}
              </div>
              <span className="text-[11px] bg-gray-700 text-gray-300 px-2 py-0.5 rounded">Voice Only (Typing Disabled)</span>
            </div>

            <div className="w-full min-h-20 bg-gray-900 border border-gray-700 rounded-xl p-3.5 text-sm leading-relaxed select-none">
              {draftAnswer ? (
                <p className="text-gray-100">{draftAnswer}</p>
              ) : (
                <p className="text-gray-500 italic">
                  {phase === "listening"
                    ? "Listening to your microphone... Speak your answer aloud."
                    : "Waiting for AI interviewer..."}
                </p>
              )}
            </div>

            {phase === "listening" && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRetryAnswer}
                    className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-lg text-xs font-medium"
                  >
                    ↺ Clear &amp; Re-speak
                  </button>
                  {sttSupported && !isRecording && (
                    <button
                      type="button"
                      onClick={() => startRecording()}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium"
                    >
                      🎤 Resume Voice
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!draftAnswer.trim()}
                  onClick={() => handleConversationalTurn(draftAnswer, true)}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-sm font-semibold"
                >
                  Done Speaking / Submit →
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Candidate Video & Controls */}
        <div className="w-full lg:w-72 flex flex-col gap-3">
          <div className="relative bg-gray-800 rounded-2xl overflow-hidden aspect-video">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className={`w-full h-full object-cover ${!camOn ? "opacity-0" : ""}`}
            />
            {!camOn && (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-800">
                <div className="text-center">
                  <div className="text-4xl mb-2">📷</div>
                  <p className="text-gray-400 text-sm">Camera off</p>
                </div>
              </div>
            )}
            <div className="absolute bottom-2 left-2 bg-black/60 text-white text-xs px-2 py-1 rounded">
              You (Monitored)
            </div>
          </div>

          {/* Media & Speaker Controls */}
          <div className="bg-gray-800 rounded-2xl p-4 space-y-2.5">
            <button
              onClick={toggleMic}
              className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-medium text-sm transition-colors ${
                micOn ? "bg-gray-700 text-white hover:bg-gray-600" : "bg-red-600 text-white hover:bg-red-700"
              }`}
            >
              {micOn ? "🎤 Mic On" : "🔇 Mic Muted"}
            </button>
            <button
              onClick={toggleCamera}
              className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-medium text-sm transition-colors ${
                camOn ? "bg-gray-700 text-white hover:bg-gray-600" : "bg-red-600 text-white hover:bg-red-700"
              }`}
            >
              {camOn ? "📷 Camera On" : "🚫 Camera Off"}
            </button>
            <button
              onClick={toggleSpeaker}
              className={`w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-medium text-sm transition-colors ${
                speakerOn ? "bg-gray-700 text-white hover:bg-gray-600" : "bg-amber-600 text-white hover:bg-amber-700"
              }`}
            >
              {speakerOn ? "🔊 Speaker On" : "🔈 AI Voice Muted"}
            </button>
          </div>

          {/* Interview info */}
          <div className="bg-gray-800 rounded-2xl p-4 text-xs text-gray-400 space-y-1.5">
            <div className="flex justify-between"><span>Role</span><span className="text-white">{interview?.jobRole}</span></div>
            <div className="flex justify-between"><span>Difficulty</span><span className="text-white">{interview?.difficulty}</span></div>
            <div className="flex justify-between"><span>Language</span><span className="text-white">{interview?.language || "English"}</span></div>
            <div className="flex justify-between"><span>Elapsed</span><span className="text-white font-mono">{formatTime(elapsed)}</span></div>
            <div className="flex justify-between"><span>Tab Switches</span><span className={tabSwitchCount > 0 ? "text-amber-300 font-semibold" : "text-white"}>{tabSwitchCount}/{MAX_TAB_SWITCHES}</span></div>
            <div className="flex justify-between"><span>Progress</span><span className="text-white">{questionIndex + 1}/{totalQuestions}</span></div>
          </div>
        </div>
      </div>

      {/* End Interview Modal */}
      {showEndModal && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full mx-4">
            <h3 className="text-lg font-bold mb-2">End Interview?</h3>
            <p className="text-gray-600 text-sm mb-5">
              Are you sure you want to end the interview now? Your responses so far will be saved and evaluated.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowEndModal(false)}
                className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50"
              >
                Continue
              </button>
              <button
                onClick={() => handleEndInterview(true)}
                disabled={ending}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {ending ? "Ending..." : "End Interview"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
