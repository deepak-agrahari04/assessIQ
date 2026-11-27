import React, { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { serverUrl } from "../App";
import Editor from "@monaco-editor/react";
import {
  FaKey,
  FaShieldAlt,
  FaExclamationTriangle,
  FaClock,
  FaExpand,
  FaCheckCircle,
  FaTimesCircle,
  FaCode,
  FaListUl,
  FaPlay,
  FaPaperPlane,
  FaWifi,
  FaExclamationCircle,
  FaSave,
  FaVideo,
  FaMicrophone,
} from "react-icons/fa";

export default function CandidatePortal() {
  const [searchParams] = useSearchParams();

  // Navigation Steps: "code_entry" | "instructions" | "test" | "disqualified" | "completed"
  const [step, setStep] = useState("code_entry");

  // Authentication & Verification State
  const [accessCode, setAccessCode] = useState(searchParams.get("code") || "");
  const [candidateToken, setCandidateToken] = useState(
    sessionStorage.getItem("candidateToken") || ""
  );
  const [candidateInfo, setCandidateInfo] = useState(null);
  const [assessmentMeta, setAssessmentMeta] = useState(null);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState("");

  // Test Attempt State
  const [attemptId, setAttemptId] = useState("");
  const [sections, setSections] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  // Candidate Answers State
  const [mcqAnswers, setMcqAnswers] = useState({}); // { [questionId]: optionIndex }
  const [codeAnswers, setCodeAnswers] = useState({}); // { [questionId]: { code, language } }

  // Save & Network Status
  const [saveStatus, setSaveStatus] = useState("All changes saved");
  const [networkError, setNetworkError] = useState(false);
  const autoSaveTimersRef = useRef({}); // debounce timers per questionId

  // Run/Submit Code State
  const [runResults, setRunResults] = useState({}); // { [questionId]: results }
  const [submitResults, setSubmitResults] = useState({}); // { [questionId]: result }
  const [isRunning, setIsRunning] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [showFinalizeConfirm, setShowFinalizeConfirm] = useState(false);

  // Proctoring Violations State
  const [violationCount, setViolationCount] = useState(0);
  const [activeWarningModal, setActiveWarningModal] = useState(null);
  const [disqualificationReason, setDisqualificationReason] = useState("");
  const lastViolationTimeRef = useRef(0);

  // Webcam & Microphone Proctoring State
  const mediaStreamRef = useRef(null);
  const previewVideoRef = useRef(null);
  const testVideoRef = useRef(null);
  const audioContextRef = useRef(null);
  const [mediaStatus, setMediaStatus] = useState("pending"); // "pending" | "granted" | "denied"
  const [mediaError, setMediaError] = useState("");
  const [micLevel, setMicLevel] = useState(0);
  const [audioAlertBanner, setAudioAlertBanner] = useState(false);

  const stopMediaMonitoring = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, []);

  const requestCameraAndMic = async () => {
    setMediaError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
        audio: true,
      });
      mediaStreamRef.current = stream;
      setMediaStatus("granted");
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = stream;
      }
    } catch (err) {
      setMediaStatus("denied");
      setMediaError(
        err?.message || "Camera and Microphone access is required to take this proctored assessment."
      );
    }
  };

  // Attach active stream to video elements when step changes
  useEffect(() => {
    if (step === "instructions" && previewVideoRef.current && mediaStreamRef.current) {
      previewVideoRef.current.srcObject = mediaStreamRef.current;
    }
    if (step === "test" && testVideoRef.current && mediaStreamRef.current) {
      testVideoRef.current.srcObject = mediaStreamRef.current;
    }
    if (step === "completed" || step === "disqualified") {
      stopMediaMonitoring();
    }
  }, [step, mediaStatus, stopMediaMonitoring]);

  // Cleanup media streams on unmount
  useEffect(() => {
    return () => stopMediaMonitoring();
  }, [stopMediaMonitoring]);

  // Webcam Snapshot Capture + Track-End Detection + Mic Volume Monitoring during Test
  useEffect(() => {
    if (step !== "test" || !mediaStreamRef.current || !candidateToken) return;

    const stream = mediaStreamRef.current;
    const videoTrack = stream.getVideoTracks()[0];
    const audioTrack = stream.getAudioTracks()[0];

    const handleVideoEnded = () => triggerProctoringViolation("camera_disabled");
    const handleAudioEnded = () => triggerProctoringViolation("mic_disabled");

    if (videoTrack) videoTrack.addEventListener("ended", handleVideoEnded);
    if (audioTrack) audioTrack.addEventListener("ended", handleAudioEnded);

    // Periodic webcam snapshot upload (every 30s, plus initial capture after 3s)
    const captureAndUploadSnapshot = async () => {
      const video = testVideoRef.current;
      if (!video || video.readyState < 2) return;

      const canvas = document.createElement("canvas");
      canvas.width = 480;
      canvas.height = 360;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        async (blob) => {
          if (!blob) return;
          const formData = new FormData();
          formData.append("snapshot", blob, `snapshot_${Date.now()}.jpg`);
          try {
            await axios.post(`${serverUrl}/api/candidate/webcam-snapshot`, formData, {
              headers: {
                Authorization: `Bearer ${candidateToken}`,
                "Content-Type": "multipart/form-data",
              },
            });
          } catch (err) {
            console.warn("Snapshot upload skipped:", err?.message);
          }
        },
        "image/jpeg",
        0.7
      );
    };

    const initialSnapTimer = setTimeout(captureAndUploadSnapshot, 3000);
    const snapInterval = setInterval(captureAndUploadSnapshot, 30000);

    // Real-time Microphone Level & Sustained Noise Monitoring
    let micInterval = null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      let loudStreak = 0;
      let lastAlertTime = 0;

      micInterval = setInterval(() => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = Math.min(100, Math.round((sum / dataArray.length / 128) * 100));
        setMicLevel(avg);

        if (avg > 45) {
          loudStreak += 1;
          const now = Date.now();
          // Sustained loud speech/noise for ~3 seconds, debounced 15s
          if (loudStreak >= 6 && now - lastAlertTime > 15000) {
            lastAlertTime = now;
            loudStreak = 0;
            setAudioAlertBanner(true);
            setTimeout(() => setAudioAlertBanner(false), 4000);
            axios
              .post(
                `${serverUrl}/api/candidate/audio-alert`,
                { level: avg },
                { headers: { Authorization: `Bearer ${candidateToken}` } }
              )
              .catch(() => {});
          }
        } else {
          loudStreak = 0;
        }
      }, 500);
    } catch (err) {
      console.warn("Mic monitoring unavailable:", err?.message);
    }

    return () => {
      clearTimeout(initialSnapTimer);
      clearInterval(snapInterval);
      if (micInterval) clearInterval(micInterval);
      if (videoTrack) videoTrack.removeEventListener("ended", handleVideoEnded);
      if (audioTrack) audioTrack.removeEventListener("ended", handleAudioEnded);
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    };
  }, [step, candidateToken]);

  // Auto-verify if code passed in URL query parameter on first mount
  useEffect(() => {
    const urlCode = searchParams.get("code");
    if (urlCode && !candidateToken) {
      setAccessCode(urlCode);
      handleVerifyCode(urlCode);
    }
  }, []);

  // Authoritative Countdown Timer
  useEffect(() => {
    if (step !== "test" || remainingSeconds <= 0) return;

    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleTimeExpired();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [step, remainingSeconds]);

  // Proctoring Listeners: Fullscreen, Tab Switch & Window Blur
  useEffect(() => {
    if (step !== "test") return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        triggerProctoringViolation("tab_switch");
      }
    };

    const handleWindowBlur = () => {
      triggerProctoringViolation("window_blur");
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement) {
        triggerProctoringViolation("fullscreen_exit");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, [step, candidateToken, violationCount]);

  // Trigger Proctoring Violation to Backend
  const triggerProctoringViolation = async (violationType) => {
    const now = Date.now();
    // Anti-double-counting debounce: 1500ms
    if (now - lastViolationTimeRef.current < 1500) {
      return;
    }
    lastViolationTimeRef.current = now;

    try {
      const res = await axios.post(
        `${serverUrl}/api/candidate/violation`,
        { violationType },
        { headers: { Authorization: `Bearer ${candidateToken}` } }
      );

      if (res.data?.success) {
        if (res.data.debounced) return;

        const count = res.data.violationCount;
        setViolationCount(count);

        if (res.data.terminated || count >= 3) {
          setDisqualificationReason(res.data.message);
          setStep("disqualified");
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
        } else if (count === 1) {
          setActiveWarningModal(1);
        } else if (count === 2) {
          setActiveWarningModal(2);
        }
      }
    } catch (err) {
      console.error("Failed to record proctoring violation:", err);
    }
  };

  // Re-engage Fullscreen Mode
  const enterFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch (e) {
      console.warn("Fullscreen request error:", e);
    }
  };

  // 1. Verify Access Code
  const handleVerifyCode = async (codeToVerify) => {
    const code = (codeToVerify || accessCode).trim().toUpperCase();
    if (!code) {
      setVerifyError("Please enter your 8-digit access code (e.g. IQ-A1B2C3D4).");
      return;
    }

    setVerifyLoading(true);
    setVerifyError("");

    try {
      const res = await axios.post(`${serverUrl}/api/candidate/verify-code`, {
        accessCode: code,
      });

      if (res.data?.success) {
        setCandidateToken(res.data.candidateToken);
        sessionStorage.setItem("candidateToken", res.data.candidateToken);
        setCandidateInfo(res.data.candidate);
        setAssessmentMeta(res.data.assessment);
        setStep("instructions");
      }
    } catch (err) {
      setVerifyError(
        err.response?.data?.message || "Failed to verify access code. Please try again."
      );
    } finally {
      setVerifyLoading(false);
    }
  };

  // 2. Start Assessment Attempt (After Agreement)
  const handleStartAssessment = async () => {
    if (!agreedToTerms) {
      alert("You must agree to the instructions and proctoring policy to start.");
      return;
    }

    try {
      await enterFullscreen();

      const res = await axios.post(
        `${serverUrl}/api/candidate/start-attempt`,
        { agreeToTerms: true },
        { headers: { Authorization: `Bearer ${candidateToken}` } }
      );

      if (res.data?.success) {
        setAttemptId(res.data.attemptId);
        setRemainingSeconds(res.data.remainingSeconds);
        setSections(res.data.sections || []);
        setQuestions(res.data.questions || []);
        setActiveSectionIdx(res.data.currentSectionIndex || 0);
        setViolationCount(res.data.proctoringViolationCount || 0);

        // Prepopulate existing answers if resuming
        const mcqMap = {};
        (res.data.mcqAnswers || []).forEach((a) => {
          mcqMap[a.questionId] = a.selectedOptionIndex;
        });
        setMcqAnswers(mcqMap);

        const codeMap = {};
        (res.data.codeSubmissions || []).forEach((c) => {
          codeMap[c.questionId] = { code: c.code, language: c.language };
        });
        setCodeAnswers(codeMap);

        setStep("test");
      }
    } catch (err) {
      alert(err.response?.data?.message || "Failed to initialize assessment.");
    }
  };

  // ── Auto-save MCQ answer to backend (debounced) ──
  const autoSaveMcq = useCallback(async (questionId, selectedOptionIndex, token) => {
    setSaveStatus("Saving...");
    setNetworkError(false);
    try {
      await axios.post(
        `${serverUrl}/api/candidate/save-mcq`,
        { questionId, selectedOptionIndex },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setSaveStatus("All changes saved");
    } catch {
      setSaveStatus("Save failed — retrying");
      setNetworkError(true);
    }
  }, []);

  // ── Auto-save code draft to backend (debounced 800ms) ──
  const debouncedSaveCode = useCallback((questionId, code, language, token) => {
    if (autoSaveTimersRef.current[questionId]) {
      clearTimeout(autoSaveTimersRef.current[questionId]);
    }
    setSaveStatus("Saving...");
    setNetworkError(false);
    autoSaveTimersRef.current[questionId] = setTimeout(async () => {
      try {
        await axios.post(
          `${serverUrl}/api/candidate/save-code`,
          { questionId, code, language },
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setSaveStatus("All changes saved");
        setNetworkError(false);
      } catch {
        setSaveStatus("Save failed — retrying");
        setNetworkError(true);
      }
    }, 800);
  }, []);

  // ── Run Code (visible test cases only) ──
  const handleRunCode = async (question) => {
    const qId = question._id;
    const { code, language } = codeAnswers[qId] || {};
    setCodeError("");
    if (!code?.trim()) {
      setCodeError("Please write some code before running.");
      return;
    }
    setIsRunning(true);
    setRunResults((prev) => ({ ...prev, [qId]: null }));
    try {
      const res = await axios.post(
        `${serverUrl}/api/candidate/run-code`,
        { questionId: qId, code, language: language || "python" },
        { headers: { Authorization: `Bearer ${candidateToken}` } }
      );
      setRunResults((prev) => ({ ...prev, [qId]: res.data }));
    } catch (err) {
      setRunResults((prev) => ({
        ...prev,
        [qId]: { error: err.response?.data?.message || "Run failed" },
      }));
    } finally {
      setIsRunning(false);
    }
  };

  // ── Submit Code (hidden test cases, scored) ──
  const handleSubmitCode = async (question) => {
    const qId = question._id;
    const { code, language } = codeAnswers[qId] || {};
    setCodeError("");
    if (!code?.trim()) {
      setCodeError("Please write your solution before submitting.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await axios.post(
        `${serverUrl}/api/candidate/submit-code`,
        { questionId: qId, code, language: language || "python" },
        { headers: { Authorization: `Bearer ${candidateToken}` } }
      );
      setSubmitResults((prev) => ({ ...prev, [qId]: res.data }));
    } catch (err) {
      setCodeError(err.response?.data?.message || "Submission failed. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Finalize & Submit entire attempt ──
  const handleFinalizeSubmit = () => {
    setShowFinalizeConfirm(true);
  };

  const executeFinalizeSubmit = async () => {
    setShowFinalizeConfirm(false);
    try {
      await axios.post(
        `${serverUrl}/api/candidate/finalize`,
        {},
        { headers: { Authorization: `Bearer ${candidateToken}` } }
      );
    } catch {
      // Even if request fails, show completed screen — server state is authoritative
    }
    setStep("completed");
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const handleTimeExpired = async () => {
    try {
      await axios.post(
        `${serverUrl}/api/candidate/finalize`,
        {},
        { headers: { Authorization: `Bearer ${candidateToken}` } }
      );
    } catch {
      // Best-effort finalization on timeout
    }
    setStep("completed");
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };

  const formatTime = (totalSeconds) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const pad = (n) => String(n).padStart(2, "0");
    if (hours > 0) {
      return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    }
    return `${pad(minutes)}:${pad(seconds)}`;
  };

  // Section & Question Filtering
  const currentSection = sections[activeSectionIdx] || null;
  const currentSectionQuestions = currentSection
    ? questions.filter((q) => q.sectionId?.toString() === currentSection._id?.toString())
    : [];
  const currentQuestion = currentSectionQuestions[activeQuestionIdx] || null;

  // Render Helper: Step 1 - Code Entry Screen
  if (step === "code_entry") {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between">
        {/* Distraction-Free Header */}
        <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white text-lg">
              IQ
            </div>
            <span className="text-xl font-bold tracking-tight">AssessIQ</span>
          </div>
          <span className="text-xs uppercase tracking-widest text-slate-400 font-semibold">
            Assessment Portal
          </span>
        </header>

        {/* Verification Card */}
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md bg-slate-800 border border-slate-700 rounded-2xl p-8 shadow-2xl">
            <div className="w-12 h-12 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center mb-6 text-xl">
              <FaKey />
            </div>

            <h1 className="text-2xl font-bold text-white mb-2">Access Assessment</h1>
            <p className="text-sm text-slate-400 mb-6">
              Enter the unique 8-character access code provided in your official invitation email.
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleVerifyCode();
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs uppercase tracking-wider text-slate-400 font-semibold mb-2">
                  Access Code
                </label>
                <input
                  type="text"
                  placeholder="IQ-XXXXXXXX"
                  value={accessCode}
                  onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-lg font-mono tracking-widest text-white focus:outline-none focus:border-indigo-500 uppercase placeholder-slate-600"
                  maxLength={12}
                />
              </div>

              {verifyError && (
                <div className="p-3 rounded-lg bg-red-950/60 border border-red-800 text-red-300 text-xs flex items-center gap-2">
                  <FaExclamationTriangle className="flex-shrink-0" />
                  <span>{verifyError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={verifyLoading || !accessCode.trim()}
                className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold rounded-xl transition duration-200 shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2"
              >
                {verifyLoading ? "Verifying..." : "Verify & Continue"}
              </button>
            </form>

            <div className="mt-8 pt-6 border-t border-slate-700/60 flex items-center gap-3 text-xs text-slate-400">
              <FaShieldAlt className="text-indigo-400 flex-shrink-0 text-base" />
              <span>
                Protected proctored environment. Single-use access strictly monitored.
              </span>
            </div>
          </div>
        </main>

        <footer className="text-center py-4 text-xs text-slate-400 border-t border-slate-800">
          InterviewIQ Assessment Platform • Confidential Candidate Access
        </footer>
      </div>
    );
  }

  // Render Helper: Step 2 - Instructions & Pre-Test Agreement Screen
  if (step === "instructions" && assessmentMeta) {
    return (
      <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between">
        <header className="border-b border-slate-800 bg-slate-900/80 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center font-bold text-white text-lg">
              IQ
            </div>
            <span className="text-xl font-bold tracking-tight">AssessIQ</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">Candidate:</span>
            <span className="text-xs font-semibold text-white bg-slate-800 px-3 py-1 rounded-full border border-slate-700">
              {candidateInfo?.name} ({candidateInfo?.email})
            </span>
            <span className="text-xs font-bold text-indigo-400 bg-indigo-950/70 border border-indigo-800 px-2.5 py-1 rounded-full">
              {candidateInfo?.assignedSet}
            </span>
          </div>
        </header>

        <main className="flex-1 max-w-4xl w-full mx-auto p-6 md:p-8">
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 md:p-8 shadow-xl space-y-6">
            <div>
              <span className="text-xs uppercase font-bold text-indigo-400 tracking-wider">
                Assessment Instructions
              </span>
              <h1 className="text-2xl md:text-3xl font-bold text-white mt-1">
                {assessmentMeta.title}
              </h1>
              <p className="text-sm text-slate-400 mt-1">
                Role: <span className="text-slate-200 font-medium">{assessmentMeta.jobRole}</span>
              </p>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-900/60 border border-slate-700">
              <div>
                <span className="text-xs text-slate-400 block">Total Duration</span>
                <span className="text-lg font-bold text-white flex items-center gap-1.5 mt-0.5">
                  <FaClock className="text-indigo-400 text-sm" />
                  {assessmentMeta.totalDurationMinutes} mins
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Total Marks</span>
                <span className="text-lg font-bold text-white mt-0.5 block">
                  {assessmentMeta.totalMarks} Marks
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Sections</span>
                <span className="text-lg font-bold text-white mt-0.5 block">
                  {assessmentMeta.sections?.length || 0}
                </span>
              </div>
              <div>
                <span className="text-xs text-slate-400 block">Proctoring</span>
                <span className="text-lg font-bold text-emerald-400 mt-0.5 block flex items-center gap-1.5">
                  <FaShieldAlt className="text-sm" /> Active
                </span>
              </div>
            </div>

            {/* Assessment Window Timing */}
            {(assessmentMeta.availabilityWindow?.startTime || assessmentMeta.availabilityWindow?.endTime) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-indigo-950/40 border border-indigo-800/60">
                {assessmentMeta.availabilityWindow?.startTime && (
                  <div className="flex items-start gap-3">
                    <FaClock className="text-indigo-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <span className="text-xs text-slate-400 block">Assessment Opens</span>
                      <span className="text-sm font-bold text-white">
                        {new Date(assessmentMeta.availabilityWindow.startTime).toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
                {assessmentMeta.availabilityWindow?.endTime && (
                  <div className="flex items-start gap-3">
                    <FaClock className="text-red-400 mt-0.5 flex-shrink-0" />
                    <div>
                      <span className="text-xs text-slate-400 block">Assessment Closes</span>
                      <span className="text-sm font-bold text-white">
                        {new Date(assessmentMeta.availabilityWindow.endTime).toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Section Breakdown */}
            <div>
              <h3 className="text-sm font-semibold text-slate-200 uppercase tracking-wide mb-3">
                Section Overview
              </h3>
              <div className="space-y-2">
                {assessmentMeta.sections?.map((sec, idx) => (
                  <div
                    key={sec._id || idx}
                    className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/40 border border-slate-700/60 text-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-6 h-6 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center text-xs font-bold">
                        {idx + 1}
                      </span>
                      <span className="font-medium text-slate-200">{sec.name}</span>
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                        {sec.answerType}
                      </span>
                    </div>
                    <span className="text-slate-400 text-xs flex items-center gap-1">
                      <FaClock className="text-slate-400" /> {sec.durationMinutes} mins
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Proctoring Policy Notice */}
            <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-800/80 text-amber-200 space-y-2 text-xs md:text-sm">
              <div className="flex items-center gap-2 font-bold text-amber-300">
                <FaExclamationTriangle />
                <span>Strict Proctoring Rules & 3-Strike Disqualification Policy</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-slate-300 text-xs">
                <li>
                  <strong>Fullscreen Mode Required:</strong> You must enter and remain in full-screen mode throughout the test.
                </li>
                <li>
                  <strong>Zero Tab-Switching:</strong> Switching tabs, opening other applications, or minimizing the window triggers a proctoring strike.
                </li>
                <li>
                  <strong>3-Strike Rule:</strong> On the 1st violation, you receive a warning. On the 2nd violation, you receive a final warning. On the 3rd violation, your assessment is <strong>immediately terminated and failed</strong>.
                </li>
                <li>
                  <strong>Server Authoritative Timer:</strong> The timer runs continuously on the server once started. Refreshing the browser will resume remaining time without resetting strikes.
                </li>
              </ul>
            </div>

            {/* Camera & Microphone Hardware Check */}
            <div className="p-4 rounded-xl bg-slate-900/70 border border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <FaVideo className="text-indigo-400" />
                  <span>Webcam &amp; Microphone Check (Required)</span>
                </div>
                {mediaStatus === "granted" ? (
                  <span className="text-xs font-bold text-emerald-400 bg-emerald-950/70 border border-emerald-700 px-2.5 py-0.5 rounded-full">
                    Connected
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={requestCameraAndMic}
                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition flex items-center gap-1.5"
                  >
                    <FaVideo /> Enable Camera &amp; Mic
                  </button>
                )}
              </div>

              {mediaError && (
                <p className="text-xs text-red-400 bg-red-950/50 border border-red-800 rounded-lg p-2.5">
                  {mediaError}
                </p>
              )}

              {mediaStatus === "granted" && (
                <div className="flex items-center gap-4">
                  <video
                    ref={previewVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-32 h-24 rounded-lg bg-black object-cover border border-slate-700"
                  />
                  <div className="text-xs text-slate-300 space-y-1">
                    <p className="font-semibold text-emerald-400 flex items-center gap-1.5">
                      <FaCheckCircle /> Camera &amp; Microphone active
                    </p>
                    <p className="text-slate-400">
                      Periodic webcam snapshots and microphone audio levels will be monitored throughout your assessment.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Mandatory Checkbox Agreement */}
            <div className="pt-2">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={agreedToTerms}
                  onChange={(e) => setAgreedToTerms(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded border-slate-700 bg-slate-900 text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs md:text-sm text-slate-300">
                  I have read, understood, and agree to the assessment instructions and proctoring policy. I consent to full-screen mode, webcam snapshots, microphone monitoring, and browser activity monitoring.
                </span>
              </label>
            </div>

            {/* Action Buttons */}
            <div className="pt-4 flex items-center justify-between border-t border-slate-700">
              <button
                type="button"
                onClick={() => setStep("code_entry")}
                className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-400 hover:text-white hover:bg-slate-700 text-sm transition"
              >
                Back
              </button>
              <button
                type="button"
                disabled={!agreedToTerms || mediaStatus !== "granted"}
                onClick={handleStartAssessment}
                className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold text-sm transition shadow-lg shadow-indigo-600/30 flex items-center gap-2"
              >
                <FaExpand /> Start Assessment & Enter Fullscreen
              </button>
            </div>
          </div>
        </main>

        <footer className="text-center py-4 text-xs text-slate-400 border-t border-slate-800">
          InterviewIQ Proctored Assessment Engine
        </footer>
      </div>
    );
  }

  // Render Helper: Step 3 - Proctored Test Taking Interface
  if (step === "test") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col select-none">
        {/* Authoritative Proctoring Header */}
        <header className="bg-slate-900 border-b border-slate-800 px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-white">{assessmentMeta?.title || "Assessment"}</span>
            <span className="text-xs bg-indigo-950 text-indigo-300 border border-indigo-800 px-2.5 py-0.5 rounded-full font-semibold">
              {candidateInfo?.assignedSet || "Set A"}
            </span>
          </div>

          {/* Central Countdown Clock */}
          <div className="flex items-center gap-2 bg-slate-800 px-4 py-1.5 rounded-xl border border-slate-700">
            <FaClock className={remainingSeconds < 300 ? "text-red-400 animate-pulse" : "text-indigo-400"} />
            <span className={`font-mono text-base font-bold ${remainingSeconds < 300 ? "text-red-400" : "text-white"}`}>
              {formatTime(remainingSeconds)}
            </span>
          </div>

          {/* Status Indicators & Strike Badge */}
          <div className="flex items-center gap-4">
            {networkError && (
              <div className="text-xs text-red-400 bg-red-950/80 border border-red-800 px-2.5 py-1 rounded-lg flex items-center gap-1.5 animate-pulse">
                <FaWifi /> Network Error — Auto-saving paused
              </div>
            )}
            <div className="text-xs text-slate-400 flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${networkError ? "bg-red-400" : saveStatus.includes("Saving") ? "bg-amber-400 animate-spin" : "bg-emerald-400 animate-ping"}`}></span>
              {saveStatus}
            </div>

            <div
              className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${
                violationCount === 0
                  ? "bg-slate-800 border-slate-700 text-slate-300"
                  : violationCount === 1
                  ? "bg-amber-950/80 border-amber-800 text-amber-300"
                  : "bg-red-950/90 border-red-800 text-red-300 animate-bounce"
              }`}
            >
              <FaShieldAlt /> {violationCount} / 3 Strikes
            </div>
          </div>
        </header>

        {/* Section Navigation Tabs */}
        <div className="bg-slate-900/60 border-b border-slate-800 px-6 py-2 flex items-center gap-2 overflow-x-auto">
          {sections.map((sec, sIdx) => (
            <button
              key={sec._id || sIdx}
              onClick={() => {
                setActiveSectionIdx(sIdx);
                setActiveQuestionIdx(0);
              }}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-2 ${
                activeSectionIdx === sIdx
                  ? "bg-indigo-600 text-white shadow"
                  : "bg-slate-800/60 text-slate-400 hover:text-white"
              }`}
            >
              {sec.answerType === "Coding" ? <FaCode /> : <FaListUl />}
              {sec.name}
            </button>
          ))}
        </div>

        {/* Two-Pane Test Workspace */}
        <div className="flex-1 flex overflow-hidden">
          {/* Question Navigator Sidebar */}
          <div className="w-64 border-r border-slate-800 bg-slate-900/40 p-4 flex flex-col justify-between">
            <div>
              <span className="text-xs uppercase font-bold text-slate-400 tracking-wider block mb-3">
                Questions
              </span>
              <div className="grid grid-cols-4 gap-2">
                {currentSectionQuestions.map((q, qIdx) => {
                  const isAnswered =
                    q.type === "MCQ"
                      ? mcqAnswers[q._id] !== undefined
                      : Boolean(codeAnswers[q._id]?.code?.trim());
                  const isCurrent = activeQuestionIdx === qIdx;

                  return (
                    <button
                      key={q._id || qIdx}
                      onClick={() => setActiveQuestionIdx(qIdx)}
                      className={`h-10 rounded-lg text-xs font-bold transition flex items-center justify-center border ${
                        isCurrent
                          ? "border-indigo-500 bg-indigo-600 text-white"
                          : isAnswered
                          ? "border-emerald-600 bg-emerald-950/60 text-emerald-300"
                          : "border-slate-700 bg-slate-800/80 text-slate-400 hover:border-slate-600"
                      }`}
                    >
                      {qIdx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-4 border-t border-slate-800 text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-emerald-950 border border-emerald-600"></span>
                <span>Answered</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-indigo-600"></span>
                <span>Current</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-slate-800 border border-slate-700"></span>
                <span>Unvisited</span>
              </div>
            </div>
          </div>

          {/* Question & Answer Area */}
          <div className="flex-1 flex flex-col overflow-y-auto p-6 md:p-8">
            {currentQuestion ? (
              <div className="max-w-4xl mx-auto w-full space-y-6">
                {/* Question Header */}
                <div className="flex items-start justify-between border-b border-slate-800 pb-4">
                  <div>
                    <span className="text-xs uppercase font-bold text-indigo-400">
                      Question {activeQuestionIdx + 1} of {currentSectionQuestions.length}
                    </span>
                    <h2 className="text-xl font-bold text-white mt-1">
                      {currentQuestion.title}
                    </h2>
                  </div>
                  <span className="text-xs font-semibold px-3 py-1 bg-slate-800 border border-slate-700 rounded-full text-slate-300">
                    +{currentQuestion.marks} Marks
                  </span>
                </div>

                {/* Statement */}
                <div className="prose prose-invert max-w-none text-slate-300 text-sm whitespace-pre-wrap leading-relaxed">
                  {currentQuestion.statement}
                </div>

                {/* MCQ Options Rendering */}
                {currentQuestion.type === "MCQ" && currentQuestion.mcqData && (
                  <div className="space-y-3 pt-2">
                    <span className="text-xs font-semibold uppercase text-slate-400 tracking-wider block">
                      Select one correct option:
                    </span>
                    {currentQuestion.mcqData.options?.map((opt, optIdx) => {
                      const selected = mcqAnswers[currentQuestion._id] === optIdx;
                      return (
                        <div
                          key={optIdx}
                          onClick={() => {
                            setMcqAnswers((prev) => ({
                              ...prev,
                              [currentQuestion._id]: optIdx,
                            }));
                            autoSaveMcq(currentQuestion._id, optIdx, candidateToken);
                          }}
                          className={`p-4 rounded-xl border transition cursor-pointer flex items-center gap-3.5 ${
                            selected
                              ? "bg-indigo-950/70 border-indigo-500 text-white shadow-md shadow-indigo-900/30"
                              : "bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-900"
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs font-bold ${
                              selected
                                ? "border-indigo-400 bg-indigo-600 text-white"
                                : "border-slate-600 bg-slate-800 text-slate-400"
                            }`}
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </div>
                          <span className="text-sm">{opt}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Coding Problem Specifications */}
                {currentQuestion.type === "Coding" && currentQuestion.codingData && (
                  <div className="space-y-6 pt-2">
                    {/* Constraints & Formats */}
                    {currentQuestion.codingData.constraints && (
                      <div className="p-4 rounded-xl bg-slate-900/50 border border-slate-800 text-xs">
                        <span className="font-bold text-slate-400 uppercase tracking-wider block mb-1">
                          Constraints
                        </span>
                        <pre className="font-mono text-slate-300 whitespace-pre-wrap">
                          {currentQuestion.codingData.constraints}
                        </pre>
                      </div>
                    )}

                    {/* Sample Test Cases */}
                    {currentQuestion.codingData.sampleCases?.length > 0 && (
                      <div className="space-y-3">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                          Sample Test Cases
                        </span>
                        {currentQuestion.codingData.sampleCases.map((sample, sIdx) => (
                          <div
                            key={sIdx}
                            className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2 text-xs"
                          >
                            <span className="font-bold text-indigo-400 block">Sample {sIdx + 1}</span>
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <span className="text-slate-400 block mb-1">Input:</span>
                                <pre className="p-2 rounded bg-slate-950 font-mono text-slate-300">{sample.input}</pre>
                              </div>
                              <div>
                                <span className="text-slate-400 block mb-1">Output:</span>
                                <pre className="p-2 rounded bg-slate-950 font-mono text-slate-300">{sample.output}</pre>
                              </div>
                            </div>
                            {sample.explanation && (
                              <p className="text-slate-400 italic pt-1">
                                <strong>Explanation:</strong> {sample.explanation}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Coding Editor Area */}
                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                          Your Solution
                        </span>
                        <select
                          value={codeAnswers[currentQuestion._id]?.language || "python"}
                          onChange={(e) => {
                            const newLang = e.target.value;
                            setCodeAnswers((prev) => ({
                              ...prev,
                              [currentQuestion._id]: {
                                ...(prev[currentQuestion._id] || {}),
                                language: newLang,
                              },
                            }));
                          }}
                          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none"
                        >
                          <option value="python">Python 3</option>
                          <option value="java">Java 17</option>
                          <option value="cpp">C++ 17</option>
                          <option value="javascript">JavaScript (Node.js)</option>
                        </select>
                      </div>

                      {/* Monaco Code Editor */}
                      <div className="rounded-xl overflow-hidden border border-slate-700">
                        <Editor
                          height="340px"
                          language={
                            (codeAnswers[currentQuestion._id]?.language || "python") === "cpp"
                              ? "cpp"
                              : (codeAnswers[currentQuestion._id]?.language || "python") === "java"
                              ? "java"
                              : (codeAnswers[currentQuestion._id]?.language || "python") === "javascript"
                              ? "javascript"
                              : "python"
                          }
                          value={codeAnswers[currentQuestion._id]?.code || ""}
                          onChange={(val) => {
                            const newVal = val || "";
                            const currentLang = codeAnswers[currentQuestion._id]?.language || "python";
                            setCodeAnswers((prev) => ({
                              ...prev,
                              [currentQuestion._id]: {
                                ...(prev[currentQuestion._id] || {}),
                                code: newVal,
                              },
                            }));
                            debouncedSaveCode(currentQuestion._id, newVal, currentLang, candidateToken);
                          }}
                          theme="vs-dark"
                          options={{
                            fontSize: 14,
                            fontFamily: "JetBrains Mono, Fira Code, monospace",
                            minimap: { enabled: false },
                            automaticLayout: true,
                            scrollBeyondLastLine: false,
                            lineNumbers: "on",
                            roundedSelection: true,
                            cursorBlinking: "smooth",
                            tabSize: 4,
                            wordWrap: "on",
                          }}
                        />
                      </div>

                      {/* Run Code & Submit Code Action Bar */}
                      {codeError && (
                        <div className="p-3 rounded-lg bg-red-950/60 border border-red-800 text-red-300 text-xs flex items-center gap-2">
                          <FaExclamationCircle className="flex-shrink-0" />
                          <span>{codeError}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between pt-2">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={isRunning || isSubmitting}
                            onClick={() => handleRunCode(currentQuestion)}
                            className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition flex items-center gap-2"
                          >
                            <FaPlay className="text-emerald-400 text-xs" />
                            {isRunning ? "Running..." : "Run Visible Cases"}
                          </button>
                          <button
                            type="button"
                            disabled={isSubmitting || isRunning}
                            onClick={() => handleSubmitCode(currentQuestion)}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition flex items-center gap-2 shadow"
                          >
                            <FaPaperPlane className="text-xs" />
                            {isSubmitting ? "Submitting..." : "Submit Solution"}
                          </button>
                        </div>
                        {submitResults[currentQuestion._id] && (
                          <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                            <FaCheckCircle /> {submitResults[currentQuestion._id].message}
                          </span>
                        )}
                      </div>

                      {/* Run Output Display */}
                      {runResults[currentQuestion._id] && (
                        <div className="mt-3 p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-2">
                          <div className="flex items-center justify-between font-bold text-slate-300">
                            <span>Execution Result</span>
                            {runResults[currentQuestion._id].results ? (
                              <span className="text-emerald-400">
                                {runResults[currentQuestion._id].passedCount} / {runResults[currentQuestion._id].totalVisible} Visible Tests Passed
                              </span>
                            ) : null}
                          </div>
                          {runResults[currentQuestion._id].error ? (
                            <pre className="text-red-400 font-mono whitespace-pre-wrap">{runResults[currentQuestion._id].error}</pre>
                          ) : (
                            runResults[currentQuestion._id].results?.map((res, rIdx) => (
                              <div key={rIdx} className="p-2 rounded bg-slate-950 font-mono text-slate-300 space-y-1">
                                <div className="flex items-center justify-between text-slate-400">
                                  <span>Sample {res.testCaseIndex}: {res.passed ? "✅ Passed" : "❌ Failed"}</span>
                                  <span>{res.timeTakenMs || 0}ms</span>
                                </div>
                                {res.stdout && <div>Output: <span className="text-slate-200">{res.stdout}</span></div>}
                                {res.stderr && <pre className="text-red-400 whitespace-pre-wrap">{res.stderr}</pre>}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Question Navigation Controls */}
                <div className="flex items-center justify-between border-t border-slate-800 pt-6">
                  <button
                    disabled={activeQuestionIdx === 0}
                    onClick={() => setActiveQuestionIdx((prev) => prev - 1)}
                    className="px-4 py-2 rounded-xl border border-slate-800 text-xs font-semibold text-slate-400 hover:text-white disabled:opacity-30 transition"
                  >
                    Previous Question
                  </button>

                  {activeQuestionIdx < currentSectionQuestions.length - 1 ? (
                    <button
                      onClick={() => setActiveQuestionIdx((prev) => prev + 1)}
                      className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition shadow"
                    >
                      Next Question
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        if (activeSectionIdx < sections.length - 1) {
                          setActiveSectionIdx((prev) => prev + 1);
                          setActiveQuestionIdx(0);
                        } else {
                          handleFinalizeSubmit();
                        }
                      }}
                      className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white transition shadow shadow-emerald-600/30"
                    >
                      {activeSectionIdx < sections.length - 1 ? "Next Section" : "Finalize & Submit"}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-500 text-sm">
                No questions found in this section.
              </div>
            )}
          </div>
        </div>

        {/* Floating Webcam & Mic Proctoring Widget */}
        {mediaStatus === "granted" && (
          <div className="fixed bottom-4 right-4 z-40 w-44 bg-slate-900/95 border border-slate-700 rounded-xl p-2 shadow-2xl space-y-1.5">
            <div className="relative rounded-lg overflow-hidden bg-black h-24">
              <video
                ref={testVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
              />
              <span className="absolute top-1.5 left-1.5 flex items-center gap-1 bg-black/70 text-[10px] font-bold text-emerald-400 px-1.5 py-0.5 rounded">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                REC
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-1">
              <FaMicrophone className={micLevel > 45 ? "text-amber-400 text-[10px]" : "text-emerald-400 text-[10px]"} />
              <div className="flex-1 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    micLevel > 45 ? "bg-amber-400" : "bg-emerald-400"
                  }`}
                  style={{ width: `${Math.max(4, micLevel)}%` }}
                />
              </div>
            </div>
            {audioAlertBanner && (
              <p className="text-[10px] text-amber-400 font-semibold text-center animate-pulse">
                High audio detected
              </p>
            )}
          </div>
        )}

        {/* In-App Finalize Assessment Confirmation Modal (prevents window_blur from native confirm) */}
        {showFinalizeConfirm && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto text-2xl">
                <FaPaperPlane />
              </div>
              <h3 className="text-xl font-bold text-white">Submit Assessment?</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Are you sure you want to submit your entire assessment now? This action cannot be undone.
              </p>
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowFinalizeConfirm(false)}
                  className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold rounded-xl text-xs transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={executeFinalizeSubmit}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs transition"
                >
                  Yes, Submit Assessment
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Proctoring Warning Modal 1 (Strike 1) */}
        {activeWarningModal === 1 && (
          <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-slate-900 border border-amber-600 rounded-2xl p-6 shadow-2xl text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto text-2xl">
                <FaExclamationTriangle />
              </div>
              <h3 className="text-xl font-bold text-white">Proctoring Warning (Strike 1 of 3)</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Tab switch or window unfocus event detected! Please return to fullscreen mode immediately.
                Continued violations will result in automatic test termination.
              </p>
              <button
                onClick={() => {
                  setActiveWarningModal(null);
                  enterFullscreen();
                }}
                className="w-full py-3 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-xl text-sm transition"
              >
                I Understand & Return to Fullscreen
              </button>
            </div>
          </div>
        )}

        {/* Proctoring Warning Modal 2 (Strike 2) */}
        {activeWarningModal === 2 && (
          <div className="fixed inset-0 bg-black/90 backdrop-blur-sm z-50 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-slate-900 border-2 border-red-600 rounded-2xl p-6 shadow-2xl text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-red-500/20 text-red-500 flex items-center justify-center mx-auto text-2xl animate-pulse">
                <FaExclamationTriangle />
              </div>
              <h3 className="text-xl font-bold text-red-400">FINAL WARNING (Strike 2 of 3)</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                You have received your second proctoring violation. <strong>One more tab switch or window exit will immediately disqualify and fail your assessment.</strong>
              </p>
              <button
                onClick={() => {
                  setActiveWarningModal(null);
                  enterFullscreen();
                }}
                className="w-full py-3 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-xl text-sm transition"
              >
                Acknowledge Final Warning
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Render Helper: Step 4 - Disqualified Screen
  if (step === "disqualified") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-red-800 rounded-2xl p-8 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-red-500/20 text-red-500 flex items-center justify-center mx-auto text-3xl">
            <FaTimesCircle />
          </div>
          <h1 className="text-2xl font-bold text-white">Assessment Disqualified</h1>
          <p className="text-xs text-red-400 font-semibold uppercase tracking-wider">
            Proctoring Policy Violation
          </p>
          <p className="text-xs text-slate-300 leading-relaxed bg-slate-950 p-4 rounded-xl border border-slate-800 text-left">
            {disqualificationReason ||
              "Your attempt has been terminated because you reached the maximum limit of 3 proctoring strikes (repeated tab-switching or window unfocus)."}
          </p>
          <p className="text-xs text-slate-400">
            This incident has been permanently logged on the company recruitment portal.
          </p>
        </div>
      </div>
    );
  }

  // Render Helper: Step 5 - Completion Screen
  if (step === "completed") {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto text-3xl">
            <FaCheckCircle />
          </div>
          <h1 className="text-2xl font-bold text-white">Assessment Submitted</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            Thank you for completing the assessment for <strong>{assessmentMeta?.title || "the role"}</strong>.
            Your answers have been securely received.
          </p>
          <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 text-left space-y-1">
            <p>Candidate: {candidateInfo?.name} ({candidateInfo?.email})</p>
            <p>Assigned Set: {candidateInfo?.assignedSet}</p>
            <p>Status: Under Evaluation</p>
          </div>
          <p className="text-xs text-slate-400">
            The recruiting team will review your submission and contact you regarding next steps.
          </p>
        </div>
      </div>
    );
  }

  return null;
}
