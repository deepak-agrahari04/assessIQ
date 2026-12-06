import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import axios from "axios";

import { serverUrl } from "../utils/api.js";

const API = `${serverUrl}/api/ai-interview`;

const EXPERIENCE_LEVELS = ["Fresher", "Junior", "Intermediate", "Experienced"];
const DIFFICULTIES = ["Easy", "Medium", "Hard"];
const DURATIONS = [15, 30, 45, 60];
const LANGUAGES = ["English", "Hindi", "Spanish", "French", "German"];

export default function AIInterviewSetup() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;

  const [form, setForm] = useState({
    title: "",
    jobRole: "",
    jobDescription: "",
    requiredSkills: "",
    experienceLevel: "Junior",
    interviewType: "Technical",
    difficulty: "Medium",
    durationMinutes: 30,
    numberOfQuestions: 5,
    language: "English",
    resumeBasedQuestions: false,
    dynamicFollowUps: true,
    webcamRequired: true,
    micRequired: true,
    maxAttempts: 1,
    expiresAt: "",
  });

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [interview, setInterview] = useState(null);

  // Invite modal
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({ candidateName: "", candidateEmail: "" });
  const [inviting, setInviting] = useState(false);
  const [inviteResult, setInviteResult] = useState(null);

  useEffect(() => {
    if (isEdit) {
      setLoading(true);
      axios
        .get(`${API}/${id}`, { withCredentials: true })
        .then((r) => {
          const iv = r.data.interview;
          setInterview(iv);
          setForm({
            title: iv.title || "",
            jobRole: iv.jobRole || "",
            jobDescription: iv.jobDescription || "",
            requiredSkills: (iv.requiredSkills || []).join(", "),
            experienceLevel: iv.experienceLevel || "Junior",
            interviewType: iv.interviewType || "Technical",
            difficulty: iv.difficulty || "Medium",
            durationMinutes: iv.durationMinutes || 30,
            numberOfQuestions: iv.numberOfQuestions || 5,
            language: iv.language || "English",
            resumeBasedQuestions: iv.resumeBasedQuestions || false,
            dynamicFollowUps: iv.dynamicFollowUps !== false,
            webcamRequired: iv.webcamRequired !== false,
            micRequired: iv.micRequired !== false,
            maxAttempts: iv.maxAttempts || 1,
            expiresAt: iv.expiresAt ? iv.expiresAt.substring(0, 10) : "",
          });
        })
        .catch(() => setError("Failed to load interview"))
        .finally(() => setLoading(false));
    }
  }, [id]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
  };

  const buildPayload = () => ({
    ...form,
    requiredSkills: form.requiredSkills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    durationMinutes: Number(form.durationMinutes),
    numberOfQuestions: Number(form.numberOfQuestions),
    maxAttempts: Number(form.maxAttempts),
    expiresAt: form.expiresAt || undefined,
  });

  const handleSaveDraft = async () => {
    if (!form.title.trim() || !form.jobRole.trim()) {
      setError("Interview Title and Job Role are required.");
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      if (isEdit) {
        await axios.put(`${API}/${id}`, buildPayload(), { withCredentials: true });
        setSuccess("Interview saved successfully!");
      } else {
        const r = await axios.post(`${API}/create`, buildPayload(), { withCredentials: true });
        setSuccess("Interview created as Draft!");
        navigate(`/ai-interview/${r.data.interview._id}`);
      }
    } catch (err) {
      setError(err.response?.data?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (!isEdit) {
      setError("Please save the interview first before publishing.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await axios.put(`${API}/${id}`, buildPayload(), { withCredentials: true });
      await axios.post(`${API}/${id}/publish`, {}, { withCredentials: true });
      setSuccess("Interview published successfully! You can now invite candidates.");
      setInterview((prev) => ({ ...prev, status: "Published" }));
    } catch (err) {
      setError(err.response?.data?.message || "Publish failed");
    } finally {
      setSaving(false);
    }
  };

  const handleInvite = async () => {
    setInviting(true);
    setInviteResult(null);
    try {
      const r = await axios.post(`${API}/${id}/invite`, inviteForm, { withCredentials: true });
      setInviteResult(r.data);
    } catch (err) {
      setInviteResult({ error: err.response?.data?.message || "Failed to send invitation" });
    } finally {
      setInviting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading interview...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/")} className="text-gray-500 hover:text-gray-700">
            ← Back
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              {isEdit ? "Edit AI Interview" : "Create AI Interview"}
            </h1>
            {interview && (
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  interview.status === "Published"
                    ? "bg-green-100 text-green-700"
                    : "bg-yellow-100 text-yellow-700"
                }`}
              >
                {interview.status}
              </span>
            )}
          </div>
        </div>
        <div className="flex gap-3">
          {isEdit && interview?.status === "Published" && (
            <button
              onClick={() => setShowInviteModal(true)}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium"
            >
              Invite Candidate
            </button>
          )}
          <button
            onClick={handleSaveDraft}
            disabled={saving}
            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 font-medium disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Draft"}
          </button>
          <button
            onClick={handlePublish}
            disabled={saving || (interview?.status === "Published")}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium disabled:opacity-50"
          >
            {interview?.status === "Published" ? "✓ Published" : "Publish"}
          </button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4">{error}</div>}
        {success && <div className="bg-green-50 border border-green-200 text-green-700 rounded-lg p-4">{success}</div>}

        {/* Basic Info */}
        <div className="bg-white rounded-xl border p-6">
          <h2 className="text-lg font-semibold mb-4">Basic Information</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Interview Title *</label>
              <input
                name="title"
                value={form.title}
                onChange={handleChange}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. Senior Java Developer Interview"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Job Role *</label>
              <input
                name="jobRole"
                value={form.jobRole}
                onChange={handleChange}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. Full Stack Developer"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Required Skills</label>
              <input
                name="requiredSkills"
                value={form.requiredSkills}
                onChange={handleChange}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="e.g. Java, Spring Boot, Microservices"
              />
              <p className="text-xs text-gray-400 mt-1">Comma-separated</p>
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Job Description</label>
              <textarea
                name="jobDescription"
                value={form.jobDescription}
                onChange={handleChange}
                rows={3}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                placeholder="Brief description of the role..."
              />
            </div>
          </div>
        </div>

        {/* Interview Config */}
        <div className="bg-white rounded-xl border p-6">
          <h2 className="text-lg font-semibold mb-4">Interview Configuration</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Experience Level</label>
              <select
                name="experienceLevel"
                value={form.experienceLevel}
                onChange={handleChange}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {EXPERIENCE_LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Difficulty</label>
              <select
                name="difficulty"
                value={form.difficulty}
                onChange={handleChange}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Duration (minutes)</label>
              <select
                name="durationMinutes"
                value={form.durationMinutes}
                onChange={handleChange}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {DURATIONS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Interview Type</label>
              <input
                value="Technical"
                disabled
                className="w-full border rounded-lg px-3 py-2 bg-gray-100 text-gray-600 cursor-not-allowed"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Interview Language</label>
              <select
                name="language"
                value={form.language}
                onChange={handleChange}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {LANGUAGES.map((lang) => (
                  <option key={lang}>{lang}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Number of Questions</label>
              <input
                type="number"
                name="numberOfQuestions"
                value={form.numberOfQuestions}
                onChange={handleChange}
                min={1}
                max={20}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Max Attempts</label>
              <input
                type="number"
                name="maxAttempts"
                value={form.maxAttempts}
                onChange={handleChange}
                min={1}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Expiry Date</label>
              <input
                type="date"
                name="expiresAt"
                value={form.expiresAt}
                onChange={handleChange}
                className="w-full border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Features */}
        <div className="bg-white rounded-xl border p-6">
          <h2 className="text-lg font-semibold mb-4">Features & Requirements</h2>
          <div className="grid grid-cols-2 gap-4">
            {[
              { name: "dynamicFollowUps", label: "Dynamic Follow-up Questions", desc: "AI asks intelligent follow-ups based on responses" },
              { name: "resumeBasedQuestions", label: "Resume-Based Questions", desc: "AI tailors questions to candidate resume" },
              { name: "webcamRequired", label: "Webcam Required", desc: "Candidate must enable webcam during interview" },
              { name: "micRequired", label: "Microphone Required", desc: "Candidate must have microphone enabled" },
            ].map((f) => (
              <label key={f.name} className="flex items-start gap-3 p-4 border rounded-lg cursor-pointer hover:bg-gray-50">
                <input
                  type="checkbox"
                  name={f.name}
                  checked={form[f.name]}
                  onChange={handleChange}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <div className="font-medium text-sm">{f.label}</div>
                  <div className="text-xs text-gray-500">{f.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* View Candidates if published */}
        {isEdit && interview?.status === "Published" && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-xl p-5 flex items-center justify-between">
            <div>
              <p className="font-semibold text-indigo-900">Interview is Published</p>
              <p className="text-sm text-indigo-700">{interview.invitationsSent} invitation(s) sent</p>
            </div>
            <button
              onClick={() => navigate(`/ai-interview/${id}/candidates`)}
              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 text-sm font-medium"
            >
              View Candidates →
            </button>
          </div>
        )}
      </div>

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-bold mb-4">Invite Candidate</h3>
            {!inviteResult ? (
              <>
                <div className="space-y-3 mb-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Candidate Name</label>
                    <input
                      value={inviteForm.candidateName}
                      onChange={(e) => setInviteForm((f) => ({ ...f, candidateName: e.target.value }))}
                      className="w-full border rounded-lg px-3 py-2"
                      placeholder="Full name"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Candidate Email</label>
                    <input
                      type="email"
                      value={inviteForm.candidateEmail}
                      onChange={(e) => setInviteForm((f) => ({ ...f, candidateEmail: e.target.value }))}
                      className="w-full border rounded-lg px-3 py-2"
                      placeholder="email@example.com"
                    />
                  </div>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => { setShowInviteModal(false); setInviteResult(null); }}
                    className="flex-1 px-4 py-2 border rounded-lg hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleInvite}
                    disabled={inviting || !inviteForm.candidateName || !inviteForm.candidateEmail}
                    className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {inviting ? "Sending..." : "Send Invitation"}
                  </button>
                </div>
              </>
            ) : inviteResult.error ? (
              <>
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4">
                  {inviteResult.error}
                </div>
                <button onClick={() => setInviteResult(null)} className="w-full px-4 py-2 border rounded-lg">
                  Try Again
                </button>
              </>
            ) : (
              <>
                <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
                  <p className="font-semibold text-green-800 mb-2">✓ Invitation Sent!</p>
                  <p className="text-sm text-green-700 mb-3">
                    Email sent to <strong>{inviteForm.candidateEmail}</strong>
                  </p>
                  <div className="bg-white border rounded p-2">
                    <p className="text-xs text-gray-500 mb-1">Invite Link:</p>
                    <p className="text-xs text-indigo-600 break-all font-mono">{inviteResult.inviteLink}</p>
                  </div>
                </div>
                <button
                  onClick={() => { setShowInviteModal(false); setInviteResult(null); setInviteForm({ candidateName: "", candidateEmail: "" }); }}
                  className="w-full px-4 py-2 bg-indigo-600 text-white rounded-lg"
                >
                  Done
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
