import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import axios from "axios";
import { serverUrl } from "../App";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import {
  FaArrowLeft,
  FaCalendarAlt,
  FaLayerGroup,
  FaCode,
  FaListUl,
  FaCheckCircle,
  FaClock,
  FaUsers,
  FaUserPlus,
  FaFileUpload,
  FaRedo,
  FaBan,
  FaKey,
  FaEnvelope,
  FaFilter,
  FaDownload,
  FaAward,
  FaCalendarCheck,
} from "react-icons/fa";

function AssessmentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { userData } = useSelector((state) => state.user);

  const [activeTab, setActiveTab] = useState("overview"); // "overview" | "invitations" | "shortlist"
  const [assessment, setAssessment] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [sets, setSets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Shortlist State (Phase 8)
  const [shortlistConfig, setShortlistConfig] = useState({
    minTotalScorePercentage: 60,
    minSectionalPercentage: 40,
    topNCapacity: "",
  });
  const [shortlistLoading, setShortlistLoading] = useState(false);
  const [shortlistData, setShortlistData] = useState(null);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [proctoringModalData, setProctoringModalData] = useState(null);
  const [proctoringLoading, setProctoringLoading] = useState(false);

  // Reschedule State
  const toLocalDateTimeInput = (isoStr) => {
    if (!isoStr) return "";
    const d = new Date(isoStr);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const [rescheduleStart, setRescheduleStart] = useState("");
  const [rescheduleEnd, setRescheduleEnd] = useState("");
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleMsg, setRescheduleMsg] = useState({ type: "", text: "" });

  // Invitation Form State
  const [inviteEmails, setInviteEmails] = useState("");
  const [candidateName, setCandidateName] = useState("");
  const [selectedSet, setSelectedSet] = useState("auto"); // "auto" | "Set A" | "Set B" | "Set C"
  const [csvFile, setCsvFile] = useState(null);
  const [inviting, setInviting] = useState(false);
  const [inviteSuccessMsg, setInviteSuccessMsg] = useState("");
  const [inviteErrorMsg, setInviteErrorMsg] = useState("");

  const fetchDetail = async () => {
    try {
      setLoading(true);
      const res = await axios.get(`${serverUrl}/api/assessment/${id}`, {
        withCredentials: true,
      });
      if (res.data?.assessment) {
        setAssessment(res.data.assessment);
        setQuestions(res.data.questions || []);
      }
    } catch (err) {
      console.error("Failed to load assessment details:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchInvitations = async () => {
    try {
      const res = await axios.get(`${serverUrl}/api/assessment/${id}/invitations`, {
        withCredentials: true,
      });
      if (res.data?.invitations) {
        setInvitations(res.data.invitations);
      }
    } catch (err) {
      console.error("Failed to load invitations:", err);
    }
  };

  const fetchSets = async () => {
    try {
      const res = await axios.get(`${serverUrl}/api/assessment/${id}/sets`, {
        withCredentials: true,
      });
      if (res.data?.sets) {
        setSets(res.data.sets);
      }
    } catch (err) {
      console.error("Failed to load sets:", err);
    }
  };

  useEffect(() => {
    if (userData && id) {
      fetchDetail();
      fetchInvitations();
      fetchSets();
    }
  }, [userData, id]);

  const handleStatusChange = async (newStatus) => {
    if (!window.confirm(`Change assessment status to '${newStatus}'?`)) return;
    setUpdatingStatus(true);
    try {
      const res = await axios.patch(
        `${serverUrl}/api/assessment/${id}/status`,
        { status: newStatus },
        { withCredentials: true }
      );
      if (res.data?.success) {
        setAssessment(res.data.assessment);
      }
    } catch (err) {
      alert(err.response?.data?.message || "Failed to update status.");
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    setRescheduleMsg({ type: "", text: "" });

    if (!rescheduleStart || !rescheduleEnd) {
      setRescheduleMsg({ type: "error", text: "Please select both start and end date-times." });
      return;
    }
    if (new Date(rescheduleEnd) <= new Date(rescheduleStart)) {
      setRescheduleMsg({ type: "error", text: "End date must be after start date." });
      return;
    }

    setRescheduling(true);
    try {
      const res = await axios.patch(
        `${serverUrl}/api/assessment/${id}/reschedule`,
        { start: new Date(rescheduleStart).toISOString(), end: new Date(rescheduleEnd).toISOString() },
        { withCredentials: true }
      );
      if (res.data?.success) {
        setAssessment(res.data.assessment);
        setRescheduleMsg({ type: "success", text: "Assessment successfully rescheduled!" });
      }
    } catch (err) {
      setRescheduleMsg({ type: "error", text: err.response?.data?.message || "Failed to reschedule." });
    } finally {
      setRescheduling(false);
    }
  };

  const handleSendInvitations = async (e) => {
    e.preventDefault();
    setInviteErrorMsg("");
    setInviteSuccessMsg("");

    if (!csvFile && !inviteEmails.trim()) {
      setInviteErrorMsg("Please enter at least one candidate email or select a CSV file.");
      return;
    }

    setInviting(true);

    try {
      if (csvFile) {
        // Upload CSV via FormData
        const formData = new FormData();
        formData.append("file", csvFile);

        const res = await axios.post(`${serverUrl}/api/assessment/${id}/invite`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
          withCredentials: true,
        });

        if (res.data?.success) {
          setInviteSuccessMsg(
            `Successfully dispatched invitations to ${res.data.invitedCount} candidate(s)! (${res.data.skippedCount || 0} skipped/duplicate)`
          );
          setCsvFile(null);
          fetchInvitations();
          fetchDetail();
        }
      } else {
        // Manual email entries (supports comma, space, or newline separated)
        const emailsArray = inviteEmails
          .split(/[\s,]+/)
          .map((e) => e.trim())
          .filter((e) => e.includes("@"));

        if (emailsArray.length === 0) {
          setInviteErrorMsg("No valid email addresses found.");
          setInviting(false);
          return;
        }

        const candidates = emailsArray.map((email, idx) => ({
          email,
          name: idx === 0 ? candidateName : "",
          assignedSet: selectedSet === "auto" ? undefined : selectedSet,
        }));

        const res = await axios.post(
          `${serverUrl}/api/assessment/${id}/invite`,
          { candidates },
          { withCredentials: true }
        );

        if (res.data?.success) {
          setInviteSuccessMsg(
            `Successfully invited ${res.data.invitedCount} candidate(s)! Access codes and invitation emails have been dispatched.`
          );
          setInviteEmails("");
          setCandidateName("");
          fetchInvitations();
          fetchDetail();
        }
      }
    } catch (err) {
      console.error("Invite error:", err);
      setInviteErrorMsg(err.response?.data?.message || "Failed to dispatch invitations.");
    } finally {
      setInviting(false);
    }
  };

  const handleResendCode = async (invitationId, email) => {
    if (!window.confirm(`Resend a freshly generated access code to ${email}?`)) return;

    try {
      const res = await axios.post(
        `${serverUrl}/api/assessment/${id}/invitations/${invitationId}/resend`,
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        alert(`Invitation resent to ${email}! New Access Code: ${res.data.accessCode}`);
        fetchInvitations();
      }
    } catch (err) {
      alert(err.response?.data?.message || "Failed to resend invitation.");
    }
  };

  const handleRevokeCode = async (invitationId, email) => {
    if (!window.confirm(`Revoke access code for ${email}? They will no longer be able to start the test.`)) return;

    try {
      const res = await axios.patch(
        `${serverUrl}/api/assessment/${id}/invitations/${invitationId}/revoke`,
        {},
        { withCredentials: true }
      );
      if (res.data?.success) {
        alert(`Access code for ${email} has been revoked.`);
        fetchInvitations();
      }
    } catch (err) {
      alert(err.response?.data?.message || "Failed to revoke access code.");
    }
  };

  const handleRunShortlist = async () => {
    setShortlistLoading(true);
    try {
      const payload = {
        minTotalScorePercentage: Number(shortlistConfig.minTotalScorePercentage) || 0,
        minSectionalPercentage: Number(shortlistConfig.minSectionalPercentage) || 0,
        topNCapacity: shortlistConfig.topNCapacity ? Number(shortlistConfig.topNCapacity) : undefined,
      };
      const res = await axios.post(`${serverUrl}/api/assessment/${id}/shortlist`, payload, {
        withCredentials: true,
      });
      if (res.data?.success) {
        setShortlistData(res.data);
      }
    } catch (err) {
      alert(err.response?.data?.message || "Failed to run shortlisting.");
    } finally {
      setShortlistLoading(false);
    }
  };

  const handleDownloadShortlistCsv = async () => {
    setDownloadingCsv(true);
    try {
      const url = `${serverUrl}/api/assessment/${id}/shortlist/export${shortlistData?.shortlistRunId ? `?shortlistRunId=${shortlistData.shortlistRunId}` : ""}`;
      const response = await axios.get(url, {
        responseType: "blob",
        withCredentials: true,
      });
      const blob = new Blob([response.data], { type: "text/csv;charset=utf-8;" });
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.setAttribute("download", `InterviewIQ_Shortlist_${assessment?.title || id}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      alert("Failed to download CSV export.");
    } finally {
      setDownloadingCsv(false);
    }
  };

  const handleViewProctoring = async (attemptId) => {
    if (!attemptId) return;
    setProctoringLoading(true);
    try {
      const res = await axios.get(`${serverUrl}/api/assessment/${id}/attempts/${attemptId}/proctoring`, {
        withCredentials: true,
      });
      if (res.data?.success) {
        setProctoringModalData(res.data);
      }
    } catch (err) {
      alert(err.response?.data?.message || "Failed to load proctoring logs.");
    } finally {
      setProctoringLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex flex-col">
        <Navbar />
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-gray-500">Loading assessment details...</p>
        </div>
        <Footer />
      </div>
    );
  }

  if (!assessment) {
    return (
      <div className="min-h-screen bg-[#f8fafc] flex flex-col">
        <Navbar />
        <div className="flex-1 flex flex-col items-center justify-center">
          <p className="text-base font-semibold text-gray-800">Assessment not found</p>
          <button
            onClick={() => navigate("/dashboard")}
            className="mt-4 text-xs font-semibold text-black underline cursor-pointer"
          >
            ← Return to Dashboard
          </button>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Navigation & Status Bar */}
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-black transition cursor-pointer"
          >
            <FaArrowLeft size={12} />
            <span>Back to Dashboard</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">Status:</span>
            <span
              className={`text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider ${
                assessment.status === "Published" || assessment.status === "Active"
                  ? "bg-green-100 text-green-800"
                  : assessment.status === "Draft"
                  ? "bg-yellow-100 text-yellow-800"
                  : "bg-gray-100 text-gray-700"
              }`}
            >
              {assessment.status}
            </span>

            {/* Quick Status Toggles */}
            {assessment.status !== "Draft" && (
              <select
                disabled={updatingStatus}
                value={assessment.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="text-xs border border-gray-300 rounded-lg px-2 py-1 bg-white focus:outline-none cursor-pointer"
              >
                <option value="Published">Published</option>
                <option value="Active">Active</option>
                <option value="Closed">Closed</option>
                <option value="Archived">Archived</option>
              </select>
            )}
          </div>
        </div>

        {/* Assessment Header Card */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm mb-6 space-y-4">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              Role: {assessment.jobRole}
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mt-0.5">
              {assessment.title}
            </h1>
            {assessment.jobDescription && (
              <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                {assessment.jobDescription}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-gray-100 text-xs">
            <div>
              <p className="text-gray-400 font-medium">Sections</p>
              <p className="font-bold text-gray-800 text-sm mt-0.5">
                {assessment.sections?.length || 0} Sections
              </p>
            </div>
            <div>
              <p className="text-gray-400 font-medium">Questions</p>
              <p className="font-bold text-gray-800 text-sm mt-0.5">
                {questions.length} Questions
              </p>
            </div>
            <div>
              <p className="text-gray-400 font-medium">Invited Candidates</p>
              <p className="font-bold text-gray-800 text-sm mt-0.5">
                {assessment.candidateCount || invitations.length} Candidates
              </p>
            </div>
            <div>
              <p className="text-gray-400 font-medium">Pricing Status</p>
              <p className="font-bold text-green-700 text-sm mt-0.5">
                {assessment.pricingRecord?.isPaid ? "₹100 Paid" : "Draft (Free)"}
              </p>
            </div>
          </div>
        </div>

        {/* Tab Controls */}
        <div className="flex border-b border-gray-200 mb-6 gap-6">
          <button
            onClick={() => setActiveTab("overview")}
            className={`pb-3 text-sm font-bold border-b-2 transition cursor-pointer ${
              activeTab === "overview"
                ? "border-black text-black"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            Overview & Sections
          </button>

          <button
            onClick={() => setActiveTab("invitations")}
            className={`pb-3 text-sm font-bold border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === "invitations"
                ? "border-black text-black"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            <FaEnvelope size={13} />
            <span>Candidate Invitations & Codes ({invitations.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("shortlist")}
            className={`pb-3 text-sm font-bold border-b-2 flex items-center gap-2 transition cursor-pointer ${
              activeTab === "shortlist"
                ? "border-black text-black"
                : "border-transparent text-gray-400 hover:text-gray-600"
            }`}
          >
            <FaAward size={13} />
            <span>Recruitment Shortlisting & CSV Export</span>
          </button>
        </div>

        {/* TAB 1: Overview & Sections */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {/* Sections & Questions */}
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-gray-900">Configured Sections</h2>

              {assessment.sections?.map((sec, secIdx) => {
                const secQuestions = questions.filter(
                  (q) => q.sectionId?.toString() === sec._id?.toString()
                );

                return (
                  <div key={sec._id || secIdx} className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-4">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                      <div className="flex items-center gap-3">
                        <div className="bg-black text-white p-2 rounded-lg">
                          {sec.answerType === "Coding" ? <FaCode size={14} /> : <FaListUl size={14} />}
                        </div>
                        <div>
                          <h3 className="font-bold text-gray-900 text-sm">{sec.name}</h3>
                          <p className="text-xs text-gray-500">
                            {sec.answerType} | {sec.durationMinutes} Minutes | {secQuestions.length} Questions
                          </p>
                        </div>
                      </div>
                    </div>

                    {sec.instructions && (
                      <p className="text-xs text-gray-600 bg-gray-50 p-3 rounded-xl">
                        Instructions: {sec.instructions}
                      </p>
                    )}

                    <div className="space-y-3">
                      {secQuestions.map((q, qIdx) => (
                        <div key={q._id || qIdx} className="border border-gray-100 rounded-xl p-4 bg-gray-50/50 text-xs space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-gray-800">
                              #{qIdx + 1}: {q.title}
                            </span>
                            <span className="font-semibold text-gray-600 bg-white border border-gray-200 px-2 py-0.5 rounded">
                              {q.marks} Mark{q.marks === 1 ? "" : "s"}
                            </span>
                          </div>

                          <p className="text-gray-700 whitespace-pre-wrap">{q.statement}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Reschedule Card — only for non-draft assessments */}
            {assessment.status !== "Draft" && (
              <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <FaCalendarAlt size={15} className="text-gray-700" />
                  <span>Reschedule Assessment Window</span>
                </h2>
                <p className="text-xs text-gray-500">
                  Change the start and end date-times of this published assessment. Questions, pricing, and invitations are not affected.
                </p>

                {/* Current window display */}
                <div className="grid grid-cols-2 gap-4 text-xs p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <div>
                    <p className="text-gray-400 font-medium mb-0.5">Current Start</p>
                    <p className="font-bold text-gray-800">
                      {assessment.availabilityWindow?.startTime
                        ? new Date(assessment.availabilityWindow.startTime).toLocaleString()
                        : "Not set"}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-400 font-medium mb-0.5">Current End</p>
                    <p className="font-bold text-gray-800">
                      {assessment.availabilityWindow?.endTime
                        ? new Date(assessment.availabilityWindow.endTime).toLocaleString()
                        : "Not set"}
                    </p>
                  </div>
                </div>

                <form onSubmit={handleReschedule} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        New Start Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        value={rescheduleStart}
                        onChange={(e) => setRescheduleStart(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        New End Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        value={rescheduleEnd}
                        onChange={(e) => setRescheduleEnd(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                  </div>

                  {rescheduleMsg.text && (
                    <div
                      className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                        rescheduleMsg.type === "success"
                          ? "bg-green-50 border-green-200 text-green-700"
                          : "bg-red-50 border-red-200 text-red-700"
                      }`}
                    >
                      {rescheduleMsg.type === "success" ? <FaCheckCircle /> : null}
                      {rescheduleMsg.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={rescheduling}
                    className="px-5 py-2.5 bg-black hover:bg-gray-800 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition flex items-center gap-2 cursor-pointer"
                  >
                    <FaCalendarAlt size={12} />
                    {rescheduling ? "Rescheduling..." : "Save New Schedule"}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Candidate Invitations & Assessment Sets */}
        {activeTab === "invitations" && (
          <div className="space-y-8">
            {/* Invite Form Card */}
            <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                    <FaUserPlus size={16} />
                    <span>Invite Eligible Candidates</span>
                  </h2>
                  <p className="text-xs text-gray-500 mt-1">
                    Send unique, cryptographically secure access codes to candidates via email.
                  </p>
                </div>

                <div className="text-xs text-gray-400">
                  Sets Configured: <strong>{sets.length || 1}</strong>
                </div>
              </div>

              {inviteErrorMsg && (
                <div className="p-3.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl">
                  {inviteErrorMsg}
                </div>
              )}
              {inviteSuccessMsg && (
                <div className="p-3.5 text-xs text-green-700 bg-green-50 border border-green-200 rounded-xl flex items-center gap-2">
                  <FaCheckCircle size={14} />
                  <span>{inviteSuccessMsg}</span>
                </div>
              )}

              <form onSubmit={handleSendInvitations} className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Enter Candidate Email(s)
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. candidate1@college.edu, candidate2@college.edu"
                      value={inviteEmails}
                      onChange={(e) => setInviteEmails(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Candidate Name (For single invite)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Rahul Sharma"
                      value={candidateName}
                      onChange={(e) => setCandidateName(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-black"
                    />
                  </div>
                </div>

                {/* Set Assignment & CSV Option */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Assigned Assessment Set
                    </label>
                    <select
                      value={selectedSet}
                      onChange={(e) => setSelectedSet(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs focus:outline-none cursor-pointer bg-white"
                    >
                      <option value="auto">Balanced Distribution (Round-Robin)</option>
                      <option value="Set A">Set A</option>
                      <option value="Set B">Set B</option>
                      <option value="Set C">Set C</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Or Upload Candidate CSV
                    </label>
                    <input
                      type="file"
                      accept=".csv"
                      onChange={(e) => setCsvFile(e.target.files[0] || null)}
                      className="w-full text-xs text-gray-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-gray-100 file:text-gray-700 hover:file:bg-gray-200 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={inviting}
                    className="bg-black hover:bg-gray-800 disabled:opacity-50 text-white text-xs font-semibold px-6 py-2.5 rounded-xl transition cursor-pointer shadow-sm flex items-center gap-2"
                  >
                    <FaEnvelope size={12} />
                    <span>{inviting ? "Dispatching Codes & Emails..." : "Dispatch Invitations"}</span>
                  </button>
                </div>
              </form>
            </div>

            {/* Invitations Table */}
            <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-bold text-gray-900">
                  Invited Candidates ({invitations.length})
                </h3>
                <button
                  onClick={fetchInvitations}
                  className="text-xs text-gray-500 hover:text-black transition cursor-pointer"
                >
                  Refresh Table
                </button>
              </div>

              {invitations.length === 0 ? (
                <p className="text-xs text-gray-400 py-8 text-center">
                  No candidates have been invited yet. Use the form above to send invitations.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 text-gray-400 uppercase tracking-wider font-semibold">
                        <th className="py-2.5 px-3">Candidate</th>
                        <th className="py-2.5 px-3">Email</th>
                        <th className="py-2.5 px-3">Assigned Set</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Invited On</th>
                        <th className="py-2.5 px-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {invitations.map((inv) => (
                        <tr key={inv._id} className="hover:bg-gray-50 transition">
                          <td className="py-3 px-3 font-semibold text-gray-900">
                            {inv.candidateName || "—"}
                          </td>
                          <td className="py-3 px-3 text-gray-600 font-mono">
                            {inv.candidateEmail}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-bold text-[11px] bg-gray-100 text-gray-800 px-2 py-0.5 rounded">
                              {inv.assignedSet}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                                inv.status === "Attempted"
                                  ? "bg-green-100 text-green-800"
                                  : inv.status === "Invited"
                                  ? "bg-blue-100 text-blue-800"
                                  : "bg-red-100 text-red-800"
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-gray-400">
                            {new Date(inv.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-3 text-right space-x-2">
                            {inv.status !== "Attempted" && inv.status !== "Revoked" && (
                              <>
                                <button
                                  onClick={() => handleResendCode(inv._id, inv.candidateEmail)}
                                  className="text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                                  title="Resend email with fresh access code"
                                >
                                  Resend
                                </button>
                                <button
                                  onClick={() => handleRevokeCode(inv._id, inv.candidateEmail)}
                                  className="text-red-500 hover:text-red-700 font-medium cursor-pointer"
                                  title="Revoke access code"
                                >
                                  Revoke
                                </button>
                              </>
                            )}
                            {inv.status === "Revoked" && (
                              <span className="text-gray-400 italic">Revoked</span>
                            )}
                            {inv.status === "Attempted" && (
                              <span className="text-green-600 font-semibold">Completed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Reschedule Card — only for non-draft assessments */}
            {assessment.status !== "Draft" && (
              <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <FaCalendarAlt size={15} className="text-gray-700" />
                  <span>Reschedule Assessment Window</span>
                </h2>
                <p className="text-xs text-gray-500">
                  Change the start and end date-times of this published assessment. Questions, pricing, and invitations are not affected.
                </p>

                {/* Current window display */}
                <div className="grid grid-cols-2 gap-4 text-xs p-4 bg-gray-50 rounded-xl border border-gray-100">
                  <div>
                    <p className="text-gray-400 font-medium mb-0.5">Current Start</p>
                    <p className="font-bold text-gray-800">
                      {assessment.availabilityWindow?.startTime
                        ? new Date(assessment.availabilityWindow.startTime).toLocaleString()
                        : "Not set"}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-400 font-medium mb-0.5">Current End</p>
                    <p className="font-bold text-gray-800">
                      {assessment.availabilityWindow?.endTime
                        ? new Date(assessment.availabilityWindow.endTime).toLocaleString()
                        : "Not set"}
                    </p>
                  </div>
                </div>

                <form onSubmit={handleReschedule} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        New Start Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        value={rescheduleStart}
                        onChange={(e) => setRescheduleStart(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        New End Date &amp; Time
                      </label>
                      <input
                        type="datetime-local"
                        value={rescheduleEnd}
                        onChange={(e) => setRescheduleEnd(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>
                  </div>

                  {rescheduleMsg.text && (
                    <div
                      className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                        rescheduleMsg.type === "success"
                          ? "bg-green-50 border-green-200 text-green-700"
                          : "bg-red-50 border-red-200 text-red-700"
                      }`}
                    >
                      {rescheduleMsg.type === "success" ? <FaCheckCircle /> : null}
                      {rescheduleMsg.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={rescheduling}
                    className="px-5 py-2.5 bg-black hover:bg-gray-800 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition flex items-center gap-2 cursor-pointer"
                  >
                    <FaCalendarAlt size={12} />
                    {rescheduling ? "Rescheduling..." : "Save New Schedule"}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
        {/* TAB 3: Shortlisting Pipeline & RFC-Sanitized CSV Export */}
        {activeTab === "shortlist" && (
          <div className="space-y-6">
            {/* Filter Configuration Card */}
            <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                    <FaFilter size={14} className="text-black" />
                    <span>Multi-Stage Recruitment Shortlisting Pipeline</span>
                  </h2>
                  <p className="text-xs text-gray-500 mt-1">
                    Configure overall cutoffs, sectional thresholds, and capacity limits. Re-run anytime without altering raw submissions.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Min Overall Score (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={shortlistConfig.minTotalScorePercentage}
                    onChange={(e) => setShortlistConfig((prev) => ({ ...prev, minTotalScorePercentage: e.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-black font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Min Sectional Score (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={shortlistConfig.minSectionalPercentage}
                    onChange={(e) => setShortlistConfig((prev) => ({ ...prev, minSectionalPercentage: e.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-black font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Top-N Capacity (Optional)</label>
                  <input
                    type="number"
                    placeholder="e.g. 50"
                    value={shortlistConfig.topNCapacity}
                    onChange={(e) => setShortlistConfig((prev) => ({ ...prev, topNCapacity: e.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-black font-semibold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-gray-500 italic">
                  * Ranking tie-breaker: Higher Total Score → Lower Completion Time Taken
                </span>
                <button
                  type="button"
                  disabled={shortlistLoading}
                  onClick={handleRunShortlist}
                  className="px-6 py-2.5 bg-black hover:bg-gray-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl transition cursor-pointer shadow flex items-center gap-2"
                >
                  <FaFilter size={11} />
                  <span>{shortlistLoading ? "Evaluating Submissions..." : "Run Shortlisting Pipeline"}</span>
                </button>
              </div>
            </div>

            {/* Waterfall Summary Funnel Table (FR-SHORT-03) */}
            {shortlistData && (
              <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
                <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                  <div>
                    <h3 className="text-sm font-bold text-gray-900">
                      Shortlisting Waterfall Funnel Summary
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Strict non-duplicative stage exclusions showing candidate retention at each filtering stage.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingCsv}
                    onClick={handleDownloadShortlistCsv}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition cursor-pointer flex items-center gap-2 shadow"
                  >
                    <FaDownload size={11} />
                    <span>{downloadingCsv ? "Preparing RFC-4180 CSV..." : "Download Sanitized CSV Export"}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                  <div className="p-3 bg-gray-50 rounded-xl border border-gray-200">
                    <span className="text-xs text-gray-400 block font-medium">1. Total Invited</span>
                    <span className="text-lg font-bold text-gray-800 mt-1 block">
                      {shortlistData.waterfall?.totalInvited ?? 0}
                    </span>
                  </div>
                  <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-100">
                    <span className="text-xs text-blue-500 block font-medium">2. Completed</span>
                    <span className="text-lg font-bold text-blue-900 mt-1 block">
                      {shortlistData.waterfall?.validCompleted ?? 0}
                    </span>
                  </div>
                  <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-100">
                    <span className="text-xs text-purple-500 block font-medium">3. Overall Cutoff</span>
                    <span className="text-lg font-bold text-purple-900 mt-1 block">
                      {shortlistData.waterfall?.passedOverallCutoff ?? 0}
                    </span>
                  </div>
                  <div className="p-3 bg-amber-50/50 rounded-xl border border-amber-100">
                    <span className="text-xs text-amber-500 block font-medium">4. Sectional Passed</span>
                    <span className="text-lg font-bold text-amber-900 mt-1 block">
                      {shortlistData.waterfall?.passedSectionalCutoffs ?? 0}
                    </span>
                  </div>
                  <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200">
                    <span className="text-xs text-emerald-700 block font-bold">5. FINAL SHORTLIST</span>
                    <span className="text-lg font-extrabold text-emerald-700 mt-1 block">
                      {shortlistData.waterfall?.finalShortlisted ?? 0}
                    </span>
                  </div>
                </div>

                {/* Ranked Shortlist Table */}
                <div className="overflow-x-auto pt-2">
                  <h4 className="text-xs font-bold text-gray-700 uppercase tracking-wider mb-3">
                    Ranked Candidates Roster ({shortlistData.allCandidates?.length ?? 0} evaluated)
                  </h4>
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-gray-200 text-gray-400 font-semibold uppercase tracking-wider">
                        <th className="py-2.5 px-3">Rank</th>
                        <th className="py-2.5 px-3">Candidate</th>
                        <th className="py-2.5 px-3">Score & %</th>
                        <th className="py-2.5 px-3">Time</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Notes</th>
                        <th className="py-2.5 px-3">Proctoring</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                      {shortlistData.allCandidates?.map((cand, cIdx) => (
                        <tr key={cand.attemptId || cIdx} className={cand.shortlistStatus === "Shortlisted" ? "bg-emerald-50/40" : ""}>
                          <td className="py-3 px-3 font-bold text-gray-900">
                            {cand.rank ? `#${cand.rank}` : "—"}
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-bold text-gray-900 block">{cand.candidateName}</span>
                            <span className="text-gray-400 text-xs block">{cand.candidateEmail}</span>
                          </td>
                          <td className="py-3 px-3">
                            <span className="font-bold text-gray-900">{cand.totalScore} pts</span>
                            <span className="text-emerald-700 font-semibold block">{cand.percentage}%</span>
                          </td>
                          <td className="py-3 px-3 text-gray-500">
                            {Math.round(cand.timeTakenSeconds / 60)} mins
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-xs font-bold inline-block ${
                                cand.shortlistStatus === "Shortlisted"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : cand.shortlistStatus === "Waitlisted"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-gray-100 text-gray-600"
                              }`}
                            >
                              {cand.shortlistStatus}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-gray-400 text-xs italic">
                            {cand.exclusionReason || "Selected"}
                          </td>
                          <td className="py-3 px-3">
                            {cand.attemptId ? (
                              <button
                                type="button"
                                disabled={proctoringLoading}
                                onClick={() => handleViewProctoring(cand.attemptId)}
                                className="px-2.5 py-1 rounded-lg bg-gray-900 hover:bg-black text-white text-[11px] font-semibold transition cursor-pointer"
                              >
                                View Logs
                              </button>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Proctoring Snapshots & Audio Alerts Modal */}
      {proctoringModalData && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Proctoring Evidence — {proctoringModalData.candidateEmail}
                </h3>
                <p className="text-xs text-gray-500">
                  Status: {proctoringModalData.status} • Strikes: {proctoringModalData.proctoringViolationCount}/3
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProctoringModalData(null)}
                className="px-3 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-xs font-semibold text-gray-700 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                Webcam Snapshots ({proctoringModalData.webcamSnapshots?.length || 0})
              </h4>
              {proctoringModalData.webcamSnapshots?.length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {proctoringModalData.webcamSnapshots.map((snap, idx) => (
                    <div key={idx} className="border border-gray-200 rounded-xl overflow-hidden bg-gray-50">
                      <img
                        src={snap.imageUrl}
                        alt={`Snapshot ${idx + 1}`}
                        className="w-full h-32 object-cover"
                      />
                      <p className="text-[11px] text-gray-500 px-2 py-1">
                        {new Date(snap.capturedAt).toLocaleTimeString()}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 italic">No webcam snapshots captured.</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Audio Noise Alerts ({proctoringModalData.audioAlerts?.length || 0})
                </h4>
                {proctoringModalData.audioAlerts?.length > 0 ? (
                  <ul className="space-y-1.5 text-xs">
                    {proctoringModalData.audioAlerts.map((a, i) => (
                      <li key={i} className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800">
                        Level {a.level}% at {new Date(a.detectedAt).toLocaleTimeString()}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-gray-400 italic">No sustained audio alerts.</p>
                )}
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Violation Logs ({proctoringModalData.violationLogs?.length || 0})
                </h4>
                {proctoringModalData.violationLogs?.length > 0 ? (
                  <ul className="space-y-1.5 text-xs">
                    {proctoringModalData.violationLogs.map((v, i) => (
                      <li key={i} className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-800">
                        <strong>{v.type}</strong> (Strike {v.count}) — {new Date(v.timestamp).toLocaleTimeString()}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-gray-400 italic">No proctoring violations recorded.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}

export default AssessmentDetail;
