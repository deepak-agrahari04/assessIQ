import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import axios from "axios";

import { serverUrl } from "../utils/api.js";

const API = `${serverUrl}/api/ai-interview`;

export default function AIInterviewJoin() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [step, setStep] = useState("loading"); // loading | info | preflight | ready | error
  const [invitationData, setInvitationData] = useState(null);
  const [error, setError] = useState("");

  // Pre-flight state
  const [camOk, setCamOk] = useState(false);
  const [micOk, setMicOk] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [hasCameraDevice, setHasCameraDevice] = useState(null);
  const [hasMicDevice, setHasMicDevice] = useState(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [connInfo, setConnInfo] = useState("");
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);
  const [permDenied, setPermDenied] = useState("");
  const [checkingPerms, setCheckingPerms] = useState(false);
  const [consent, setConsent] = useState(false);
  const [starting, setStarting] = useState(false);

  // Resume state (when resumeBasedQuestions is enabled)
  const [resumeText, setResumeText] = useState("");
  const [uploadingResume, setUploadingResume] = useState(false);
  const [resumeFileName, setResumeFileName] = useState("");

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const micPollRef = useRef(null);

  const speechRecSupported = Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const speechSynthSupported = Boolean(window.speechSynthesis);
  const mediaSupported = Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    axios
      .get(`${API}/validate/${token}`)
      .then((r) => {
        setInvitationData(r.data);
        setStep("info");
      })
      .catch((err) => {
        setError(err.response?.data?.message || "Invalid or expired invitation link");
        setStep("error");
      });

    // Check devices availability
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices.enumerateDevices().then((devices) => {
        setHasCameraDevice(devices.some((d) => d.kind === "videoinput"));
        setHasMicDevice(devices.some((d) => d.kind === "audioinput"));
      }).catch(() => {});
    }

    // Monitor network status
    const updateConn = () => {
      setIsOnline(navigator.onLine);
      const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (conn) {
        const parts = [];
        if (conn.effectiveType) parts.push(conn.effectiveType.toUpperCase());
        if (conn.downlink) parts.push(`${conn.downlink} Mbps`);
        setConnInfo(parts.join(" · "));
      }
    };
    updateConn();
    window.addEventListener("online", updateConn);
    window.addEventListener("offline", updateConn);

    return () => {
      window.removeEventListener("online", updateConn);
      window.removeEventListener("offline", updateConn);
      cleanupMedia();
    };
  }, [token]);

  // Attach video stream once step === 'ready' mounts <video>
  useEffect(() => {
    if (step === "ready" && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [step]);

  function cleanupMedia() {
    if (micPollRef.current) clearInterval(micPollRef.current);
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }

  const handleCheckDevices = async () => {
    setCheckingPerms(true);
    setPermDenied("");
    cleanupMedia();

    const needCam = interview?.webcamRequired !== false;
    const needMic = interview?.micRequired !== false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: needCam ? { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" } : false,
        audio: needMic,
      });
      streamRef.current = stream;
      if (videoRef.current && needCam) videoRef.current.srcObject = stream;
      setCamOk(!needCam || stream.getVideoTracks().length > 0);
      setMicOk(!needMic || stream.getAudioTracks().length > 0);

      // Start live mic volume meter
      if (stream.getAudioTracks().length > 0) {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          micPollRef.current = setInterval(() => {
            analyser.getByteFrequencyData(data);
            const avg = data.reduce((a, b) => a + b, 0) / data.length;
            setMicLevel(Math.min(100, Math.round((avg / 80) * 100)));
          }, 120);
        } catch {}
      }

      setStep("ready");
    } catch (err) {
      setShowTroubleshoot(true);
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setPermDenied("Camera and/or microphone permission was denied. Please allow access in your browser bar and try again.");
      } else if (err.name === "NotFoundError") {
        setPermDenied("Camera or microphone hardware not detected. Please connect your devices and retry.");
      } else {
        setPermDenied(`Device error: ${err.message}`);
      }
    } finally {
      setCheckingPerms(false);
    }
  };

  const handleResumeUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingResume(true);
    setResumeFileName(file.name);
    try {
      const fd = new FormData();
      fd.append("resume", file);
      const r = await axios.post(`${API}/parse-resume`, fd, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setResumeText(r.data.resumeText || "");
    } catch (err) {
      alert(err.response?.data?.message || "Failed to parse resume PDF. You can paste your resume text below instead.");
    } finally {
      setUploadingResume(false);
    }
  };

  const handleStartInterview = async () => {
    if (!consent) return;
    setStarting(true);
    try {
      const r = await axios.post(`${API}/session/start`, {
        token,
        resumeText,
        consentGiven: true,
      });
      const { sessionId } = r.data;
      cleanupMedia();
      await document.documentElement.requestFullscreen?.().catch(() => {});
      navigate(`/ai-interview/room/${token}/${sessionId}`);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to start interview session");
      setStarting(false);
    }
  };

  const { interview, invitation } = invitationData || {};

  const difficultyColors = {
    Easy: "text-green-600 bg-green-50",
    Medium: "text-amber-600 bg-amber-50",
    Hard: "text-red-600 bg-red-50",
  };

  if (step === "loading")
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 to-purple-50">
        <div className="text-center">
          <div className="w-14 h-14 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-5" />
          <p className="text-gray-600 text-lg">Validating invitation...</p>
        </div>
      </div>
    );

  if (step === "error")
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white rounded-2xl border p-10 text-center max-w-md">
          <div className="text-5xl mb-4">🔒</div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Access Denied</h2>
          <p className="text-gray-500 mb-6">{error}</p>
          <Link
            to={`/ai-interview/candidate?token=${encodeURIComponent(token)}`}
            className="inline-block px-4 py-2 bg-indigo-50 text-indigo-700 rounded-lg text-sm font-medium hover:bg-indigo-100 mb-3"
          >
            View My Assigned Interviews
          </Link>
          <p className="text-sm text-gray-400">
            If you believe this is an error, please contact the company that sent you this invitation.
          </p>
        </div>
      </div>
    );

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-50 flex flex-col">
      <div className="max-w-2xl mx-auto w-full px-4 py-10 flex-1">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-full text-sm font-medium mb-4">
            🤖 AI Interview Platform
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Hello, {invitation?.candidateName}!</h1>
          <p className="text-gray-500 mt-1">You've been invited to an AI technical interview</p>
          <div className="mt-2">
            <Link
              to={`/ai-interview/candidate?token=${encodeURIComponent(token)}`}
              className="text-xs text-indigo-600 hover:underline font-medium"
            >
              View All Assigned &amp; Upcoming Interviews →
            </Link>
          </div>
        </div>

        {/* Interview Info Card */}
        {step === "info" && (
          <div className="bg-white rounded-2xl border shadow-sm p-6 mb-5">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{interview?.title}</h2>
                <p className="text-indigo-600 font-medium">{interview?.jobRole}</p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-sm font-medium ${
                  difficultyColors[interview?.difficulty] || "bg-gray-50 text-gray-600"
                }`}
              >
                {interview?.difficulty}
              </span>
            </div>

            {interview?.jobDescription && (
              <p className="text-sm text-gray-600 mb-4 bg-gray-50 p-3 rounded-lg">{interview.jobDescription}</p>
            )}

            <div className="grid grid-cols-2 gap-3 mb-5">
              {[
                { icon: "⏱", label: "Duration", value: `${interview?.durationMinutes} minutes` },
                { icon: "❓", label: "Questions", value: `${interview?.numberOfQuestions} questions` },
                { icon: "🎓", label: "Level", value: interview?.experienceLevel },
                { icon: "🌐", label: "Language", value: interview?.language },
              ].map((info) => (
                <div key={info.label} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                  <span className="text-xl">{info.icon}</span>
                  <div>
                    <div className="text-xs text-gray-500">{info.label}</div>
                    <div className="font-medium text-sm">{info.value}</div>
                  </div>
                </div>
              ))}
            </div>

            {interview?.requiredSkills?.length > 0 && (
              <div className="mb-4">
                <p className="text-sm text-gray-500 mb-2">Required Skills:</p>
                <div className="flex flex-wrap gap-2">
                  {interview.requiredSkills.map((s, i) => (
                    <span key={i} className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-xs font-medium">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Requirements */}
            <div className="border rounded-lg p-3 mb-5 space-y-1">
              <p className="text-sm font-medium text-gray-700 mb-2">Requirements:</p>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <span>{interview?.webcamRequired ? "✅" : "⬜"}</span> Webcam required
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <span>{interview?.micRequired ? "✅" : "⬜"}</span> Microphone required
              </div>
              <div className="flex items-center gap-2 text-sm text-gray-600">
                <span>{interview?.dynamicFollowUps ? "✅" : "⬜"}</span> Dynamic follow-up questions enabled
              </div>
              {interview?.resumeBasedQuestions && (
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <span>📄</span> Resume-based personalized questions enabled
                </div>
              )}
            </div>

            {/* Interview Rules */}
            <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 mb-5">
              <p className="text-sm font-semibold text-amber-800 mb-2">📋 Interview Rules</p>
              <ul className="text-sm text-amber-700 space-y-1 list-disc list-inside">
                <li>Interview runs in fullscreen mode — remain in fullscreen throughout</li>
                <li>Maximum <strong>3 tab switches</strong> are permitted; a <strong>4th tab switch</strong> will automatically disqualify the interview</li>
                <li>Keep your camera and microphone active throughout</li>
                <li>Ensure you are alone in a quiet, well-lit room</li>
                <li>Speak naturally; you can ask the AI to repeat or clarify questions anytime</li>
                <li>Answer strictly based on your own knowledge and experience</li>
              </ul>
            </div>

            <button
              onClick={() => setStep("preflight")}
              className="w-full py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 transition-colors"
            >
              Proceed to Pre-Interview Technical Check →
            </button>
          </div>
        )}

        {/* Pre-flight check */}
        {(step === "preflight" || step === "ready") && (
          <div className="bg-white rounded-2xl border shadow-sm p-6 mb-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Pre-Interview Technical Check</h2>
              <span
                className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                  isOnline ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
                }`}
              >
                {isOnline ? `● Online${connInfo ? ` (${connInfo})` : ""}` : "● Offline"}
              </span>
            </div>

            {/* Live webcam preview */}
            {step === "ready" && interview?.webcamRequired !== false && (
              <div className="mb-4 relative rounded-xl overflow-hidden bg-gray-900 aspect-video">
                <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" />
                <div className="absolute bottom-3 left-3 bg-black/60 text-white text-xs px-2 py-1 rounded">
                  Live Camera Preview
                </div>
              </div>
            )}

            {/* Live Microphone Input Test Meter */}
            {step === "ready" && micOk && (
              <div className="mb-4 p-3 bg-gray-50 border rounded-xl">
                <div className="flex items-center justify-between text-xs font-medium text-gray-700 mb-1.5">
                  <span>🎤 Microphone Input Test (Speak a few words to verify)</span>
                  <span>{micLevel > 15 ? "Signal Detected" : "Listening..."}</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`h-2.5 rounded-full transition-all duration-100 ${
                      micLevel > 15 ? "bg-green-500" : "bg-indigo-400"
                    }`}
                    style={{ width: `${Math.max(4, micLevel)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Status indicators */}
            <div className="space-y-2.5 mb-5">
              {[
                {
                  icon: "📷",
                  label: "Webcam",
                  sub: hasCameraDevice === false ? "No camera hardware detected" : "Camera permission & availability",
                  ok: camOk,
                  warn: hasCameraDevice === false,
                },
                {
                  icon: "🎤",
                  label: "Microphone",
                  sub: hasMicDevice === false ? "No microphone hardware detected" : "Microphone permission & audio level",
                  ok: micOk,
                  warn: hasMicDevice === false,
                },
                {
                  icon: "🌐",
                  label: "Browser Compatibility",
                  sub: speechRecSupported && speechSynthSupported
                    ? "Media, Speech Recognition & Voice Synthesis supported"
                    : "Voice fallback enabled (Chrome/Edge recommended for live voice STT)",
                  ok: mediaSupported,
                },
                {
                  icon: "📡",
                  label: "Internet Connection",
                  sub: isOnline ? `Connected${connInfo ? ` — ${connInfo}` : ""}` : "Offline — please reconnect",
                  ok: isOnline,
                },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{item.icon}</span>
                    <div>
                      <div className="font-medium text-sm">{item.label}</div>
                      <div className="text-xs text-gray-500">{item.sub}</div>
                    </div>
                  </div>
                  {item.ok ? (
                    <span className="text-green-600 font-bold text-sm">✓ Ready</span>
                  ) : item.warn ? (
                    <span className="text-red-500 font-medium text-xs">Missing</span>
                  ) : (
                    <span className="text-gray-400 text-xs">Not tested</span>
                  )}
                </div>
              ))}
            </div>

            {permDenied && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm mb-4">
                {permDenied}
              </div>
            )}

            {/* Troubleshooting Guide Toggle */}
            <div className="mb-4">
              <button
                type="button"
                onClick={() => setShowTroubleshoot((s) => !s)}
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                {showTroubleshoot ? "Hide" : "Show"} Camera &amp; Microphone Troubleshooting Guide
              </button>
              {showTroubleshoot && (
                <div className="mt-2 p-3.5 bg-slate-50 border rounded-lg text-xs text-slate-700 space-y-1.5">
                  <p className="font-semibold">Troubleshooting Steps:</p>
                  <p>1. Click the camera/lock icon in your browser address bar and set Camera &amp; Microphone to <strong>Allow</strong>.</p>
                  <p>2. Close other video apps (Zoom, Teams, Meet) that might be locking your webcam.</p>
                  <p>3. On Windows, verify <strong>Settings → Privacy &amp; security → Camera/Microphone</strong> allows browser access.</p>
                  <p>4. Use Google Chrome or Microsoft Edge for best speech-to-text accuracy.</p>
                </div>
              )}
            </div>

            {step === "preflight" && (
              <button
                onClick={handleCheckDevices}
                disabled={checkingPerms || !isOnline}
                className="w-full py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700 disabled:opacity-50 mb-3"
              >
                {checkingPerms ? "Testing Devices..." : "Test Camera & Microphone"}
              </button>
            )}

            {/* Optional / Enabled Resume Upload */}
            {step === "ready" && interview?.resumeBasedQuestions && (
              <div className="mb-4 p-4 border border-indigo-200 bg-indigo-50/40 rounded-xl space-y-2">
                <p className="text-sm font-semibold text-gray-800">📄 Resume for Tailored Questions</p>
                <p className="text-xs text-gray-500">
                  Upload your PDF resume or paste key skills/projects so the AI can personalize technical questions.
                </p>
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleResumeUpload}
                  className="text-xs block w-full text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:text-white file:text-xs file:font-medium hover:file:bg-indigo-700"
                />
                {uploadingResume && <p className="text-xs text-indigo-600">Extracting text from {resumeFileName}...</p>}
                <textarea
                  value={resumeText}
                  onChange={(e) => setResumeText(e.target.value)}
                  rows={3}
                  placeholder="Extracted resume text or paste your summary/skills here..."
                  className="w-full border rounded-lg p-2 text-xs bg-white"
                />
              </div>
            )}

            {/* Consent + Start */}
            {step === "ready" && (
              <>
                <label className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg cursor-pointer mb-4 border">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  <span className="text-sm text-gray-700">
                    I confirm that I have read the interview rules and consent to webcam snapshots, audio transcription, and browser monitoring for evaluation integrity. I understand this session is AI-conducted and reviewed by human recruiters.
                  </span>
                </label>
                {error && <p className="text-red-600 text-sm mb-3">{error}</p>}
                <button
                  onClick={handleStartInterview}
                  disabled={!consent || starting || !isOnline}
                  className="w-full py-3 bg-green-600 text-white rounded-xl font-semibold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {starting ? "Starting Interview..." : "🚀 Start Interview"}
                </button>
              </>
            )}
          </div>
        )}

        {/* Tips */}
        <div className="bg-white rounded-xl border p-4">
          <p className="text-sm font-semibold text-gray-700 mb-2">💡 Tips for a Great Interview</p>
          <ul className="text-sm text-gray-500 space-y-1">
            <li>• Find a quiet, well-lit space</li>
            <li>• Position your face clearly in the camera frame</li>
            <li>• Use headphones to reduce echo</li>
            <li>• Take a moment to think before answering</li>
            <li>• Speak at a natural, clear pace</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
