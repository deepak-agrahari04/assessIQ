import React, { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector, useDispatch } from "react-redux";
import axios from "axios";
import { serverUrl } from "../App";
import { setUserData } from "../redux/userSlice";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import {
  FaArrowLeft,
  FaArrowRight,
  FaSave,
  FaCheckCircle,
  FaTrash,
  FaPlus,
  FaCode,
  FaListUl,
  FaClock,
  FaShieldAlt,
  FaExclamationTriangle,
} from "react-icons/fa";

function AssessmentCreator() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { id } = useParams(); // assessmentId if editing draft
  const { userData } = useSelector((state) => state.user);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [currentAssessmentId, setCurrentAssessmentId] = useState(id || null);

  // Step 1: Basic Information & Eligibility
  const [title, setTitle] = useState("");
  const [companyName, setCompanyName] = useState(userData?.name || "");
  const [jobRole, setJobRole] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [minCgpa, setMinCgpa] = useState(6.0);
  const [maxBacklogs, setMaxBacklogs] = useState(0);
  const [selectedGradYears, setSelectedGradYears] = useState([2025, 2026]);
  const [selectedBranches, setSelectedBranches] = useState(["CSE", "IT", "ECE"]);
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

  // Step 2: Sections Configuration
  const [sections, setSections] = useState([
    {
      name: "Section A - Technical MCQs",
      instructions: "Answer all questions. Each correct answer carries 1 mark.",
      durationMinutes: 30,
      answerType: "MCQ",
      order: 0,
    },
    {
      name: "Section B - DSA Coding",
      instructions: "Solve the programming problems. Pass all test cases to get full marks.",
      durationMinutes: 45,
      answerType: "Coding",
      order: 1,
    },
  ]);

  // Step 3: Questions
  const [questions, setQuestions] = useState([]);
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);

  const availableBranches = ["CSE", "IT", "ECE", "EEE", "MECH", "CIVIL", "AIDS", "CSBS"];
  const availableGradYears = [2024, 2025, 2026, 2027];

  const walletBalance = userData?.walletBalance ?? userData?.credits ?? 0;

  // Load existing draft if editing
  useEffect(() => {
    if (id) {
      const loadAssessment = async () => {
        try {
          setLoading(true);
          const res = await axios.get(`${serverUrl}/api/assessment/${id}`, {
            withCredentials: true,
          });
          const a = res.data?.assessment;
          if (a) {
            setCurrentAssessmentId(a._id);
            setTitle(a.title || "");
            setJobRole(a.jobRole || "");
            setJobDescription(a.jobDescription || "");
            if (a.eligibility) {
              setMinCgpa(a.eligibility.minCgpa ?? 6.0);
              setMaxBacklogs(a.eligibility.maxBacklogs ?? 0);
              setSelectedGradYears(a.eligibility.graduationYears || [2025, 2026]);
              setSelectedBranches(a.eligibility.branches || ["CSE", "IT"]);
            }
            if (a.availabilityWindow) {
              if (a.availabilityWindow.startTime) {
                setStartTime(new Date(a.availabilityWindow.startTime).toISOString().slice(0, 16));
              }
              if (a.availabilityWindow.endTime) {
                setEndTime(new Date(a.availabilityWindow.endTime).toISOString().slice(0, 16));
              }
            }
            if (a.sections && a.sections.length > 0) {
              setSections(a.sections);
            }
          }
          if (res.data?.questions) {
            setQuestions(res.data.questions);
          }
        } catch (err) {
          setErrorMsg("Failed to load assessment draft.");
        } finally {
          setLoading(false);
        }
      };
      loadAssessment();
    }
  }, [id]);

  // Handle Section operations
  const handleAddSection = () => {
    const newOrder = sections.length;
    setSections([
      ...sections,
      {
        name: `Section ${String.fromCharCode(65 + newOrder)}`,
        instructions: "",
        durationMinutes: 30,
        answerType: "MCQ",
        order: newOrder,
      },
    ]);
  };

  const handleRemoveSection = (indexToRemove) => {
    if (sections.length <= 1) {
      alert("An assessment must have at least one section.");
      return;
    }
    const updated = sections.filter((_, idx) => idx !== indexToRemove);
    setSections(updated);
    // Also remove questions belonging to that section
    setQuestions(questions.filter((q) => q.sectionIndex !== indexToRemove));
    if (activeSectionIndex >= updated.length) {
      setActiveSectionIndex(0);
    }
  };

  const handleUpdateSection = (index, field, value) => {
    const updated = [...sections];
    updated[index][field] = value;
    setSections(updated);
  };

  // Handle Question operations
  const handleAddQuestion = () => {
    const currentSection = sections[activeSectionIndex];
    if (!currentSection) return;

    if (currentSection.answerType === "MCQ") {
      setQuestions([
        ...questions,
        {
          sectionIndex: activeSectionIndex,
          type: "MCQ",
          title: `Question ${questions.filter((q) => q.sectionIndex === activeSectionIndex).length + 1}`,
          statement: "",
          marks: 1,
          mcqData: {
            options: ["", "", "", ""],
            correctOptionIndex: 0,
            negativeMarks: 0,
            explanation: "",
          },
        },
      ]);
    } else {
      setQuestions([
        ...questions,
        {
          sectionIndex: activeSectionIndex,
          type: "Coding",
          title: `Problem ${questions.filter((q) => q.sectionIndex === activeSectionIndex).length + 1}`,
          statement: "",
          marks: 10,
          codingData: {
            inputFormat: "",
            outputFormat: "",
            constraints: "",
            sampleCases: [
              { input: "1 2", output: "3", explanation: "1 + 2 = 3" },
              { input: "5 5", output: "10", explanation: "5 + 5 = 10" },
            ],
            visibleCases: [],
            hiddenTestCases: [
              { input: "100 200", output: "300" },
              { input: "0 0", output: "0" },
            ],
            timeLimitSeconds: 2,
            memoryLimitMB: 256,
            questionTimerMinutes: 15,
            allowedLanguages: ["java", "python", "cpp", "javascript"],
          },
        },
      ]);
    }
  };

  const handleRemoveQuestion = (questionIndexInArray) => {
    setQuestions(questions.filter((_, idx) => idx !== questionIndexInArray));
  };

  const handleSaveDraft = async (silent = false) => {
    if (!title.trim() || !jobRole.trim()) {
      if (!silent) setErrorMsg("Please provide at least an Assessment Title and Job Role to save a draft.");
      return null;
    }

    setSavingDraft(true);
    if (!silent) {
      setErrorMsg("");
      setSuccessMsg("");
    }

    try {
      const payload = {
        assessmentId: currentAssessmentId,
        title,
        jobRole,
        jobDescription,
        eligibility: {
          minCgpa: Number(minCgpa),
          maxBacklogs: Number(maxBacklogs),
          graduationYears: selectedGradYears,
          branches: selectedBranches,
        },
        availabilityWindow: {
          startTime: startTime ? new Date(startTime) : undefined,
          endTime: endTime ? new Date(endTime) : undefined,
        },
        sections,
        questions,
      };

      const res = await axios.post(`${serverUrl}/api/assessment/draft`, payload, {
        withCredentials: true,
      });

      if (res.data?.success) {
        const savedId = res.data.assessment._id;
        setCurrentAssessmentId(savedId);
        if (!silent) setSuccessMsg("Assessment draft saved successfully. (₹0 charged)");
        return savedId;
      }
    } catch (err) {
      if (!silent) setErrorMsg(err.response?.data?.message || "Failed to save draft.");
    } finally {
      setSavingDraft(false);
    }
    return null;
  };

  const handlePublish = async () => {
    setErrorMsg("");
    setSuccessMsg("");

    // Step 1: Save latest changes first
    const savedId = await handleSaveDraft(true);
    const targetId = savedId || currentAssessmentId;

    if (!targetId) {
      setErrorMsg("Failed to save assessment before publishing. Please check required fields.");
      return;
    }

    // Step 2: Validate wallet balance
    if (walletBalance < 100) {
      setErrorMsg(
        `Insufficient wallet balance. You have ₹${walletBalance}, but publishing requires ₹100. Please top up your wallet.`
      );
      return;
    }

    if (!window.confirm("Publishing will consume ₹100 from your company wallet. Do you want to proceed?")) {
      return;
    }

    setPublishing(true);
    try {
      const res = await axios.post(
        `${serverUrl}/api/assessment/${targetId}/publish`,
        {},
        { withCredentials: true }
      );

      if (res.data?.success) {
        alert("Assessment published successfully! ₹100 deducted from your wallet.");
        // Update wallet balance in redux
        if (typeof res.data.walletBalance === "number") {
          dispatch(setUserData({ ...userData, walletBalance: res.data.walletBalance }));
        }
        navigate("/dashboard");
      }
    } catch (err) {
      console.error("Publish error:", err);
      if (err.response?.status === 402) {
        setErrorMsg("Payment required: Insufficient wallet balance. Please add money via Razorpay.");
      } else {
        setErrorMsg(err.response?.data?.message || "Failed to publish assessment.");
      }
    } finally {
      setPublishing(false);
    }
  };

  const currentSection = sections[activeSectionIndex];
  const activeQuestions = questions
    .map((q, idx) => ({ ...q, originalIndex: idx }))
    .filter((q) => q.sectionIndex === activeSectionIndex);

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Header Navigation */}
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => navigate("/dashboard")}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-black transition cursor-pointer"
          >
            <FaArrowLeft size={12} />
            <span>Back to Dashboard</span>
          </button>

          <div className="flex items-center gap-3">
            <button
              onClick={() => handleSaveDraft(false)}
              disabled={savingDraft}
              className="flex items-center gap-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
            >
              <FaSave size={12} />
              <span>{savingDraft ? "Saving..." : "Save Draft (Free)"}</span>
            </button>
          </div>
        </div>

        {/* Wizard Step Indicator */}
        <div className="bg-white border border-gray-200 rounded-2xl p-4 sm:p-6 shadow-sm mb-6">
          <div className="flex items-center justify-between max-w-2xl mx-auto">
            <div
              onClick={() => setStep(1)}
              className={`flex items-center gap-2 cursor-pointer ${
                step === 1 ? "text-black font-bold" : "text-gray-400"
              }`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  step === 1 ? "bg-black text-white" : "bg-gray-100 text-gray-500"
                }`}
              >
                1
              </div>
              <span className="text-xs sm:text-sm">Basic Info & Eligibility</span>
            </div>

            <div className="h-0.5 w-12 bg-gray-200"></div>

            <div
              onClick={() => setStep(2)}
              className={`flex items-center gap-2 cursor-pointer ${
                step === 2 ? "text-black font-bold" : "text-gray-400"
              }`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  step === 2 ? "bg-black text-white" : "bg-gray-100 text-gray-500"
                }`}
              >
                2
              </div>
              <span className="text-xs sm:text-sm">Sections & Timing</span>
            </div>

            <div className="h-0.5 w-12 bg-gray-200"></div>

            <div
              onClick={() => setStep(3)}
              className={`flex items-center gap-2 cursor-pointer ${
                step === 3 ? "text-black font-bold" : "text-gray-400"
              }`}
            >
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                  step === 3 ? "bg-black text-white" : "bg-gray-100 text-gray-500"
                }`}
              >
                3
              </div>
              <span className="text-xs sm:text-sm">Questions & Limits</span>
            </div>
          </div>
        </div>

        {/* Status Alerts */}
        {errorMsg && (
          <div className="mb-6 p-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2">
            <FaExclamationTriangle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="mb-6 p-4 text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl flex items-center gap-2">
            <FaCheckCircle size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* STEP 1: Basic Information & Eligibility */}
        {step === 1 && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Step 1: Basic Information & Eligibility</h2>
              <p className="text-xs text-gray-500 mt-1">
                Configure job details, test windows, and candidate eligibility criteria.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Assessment Title *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Graduate Software Engineer Assessment 2026"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-black"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Target Job Role *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Software Development Engineer (SDE-1)"
                  value={jobRole}
                  onChange={(e) => setJobRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-black"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Job Description / Role Overview (Optional)
              </label>
              <textarea
                rows={3}
                placeholder="Brief summary of responsibilities, tech stack, and evaluation context..."
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-black"
              />
            </div>

            <div className="border-t border-gray-100 pt-6">
              <h3 className="text-sm font-bold text-gray-900 mb-3">Academic Eligibility Criteria</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Minimum CGPA (Scale 0 - 10)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="10"
                    value={minCgpa}
                    onChange={(e) => setMinCgpa(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Maximum Allowed Active Backlogs
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={maxBacklogs}
                    onChange={(e) => setMaxBacklogs(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-black"
                  />
                </div>
              </div>

              {/* Graduation Years */}
              <div className="mb-4">
                <label className="block text-xs font-semibold text-gray-700 mb-2">
                  Eligible Graduation Years
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableGradYears.map((yr) => {
                    const isChecked = selectedGradYears.includes(yr);
                    return (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => {
                          if (isChecked) {
                            setSelectedGradYears(selectedGradYears.filter((y) => y !== yr));
                          } else {
                            setSelectedGradYears([...selectedGradYears, yr]);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          isChecked
                            ? "bg-black text-white border-black"
                            : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        {yr}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Eligible Branches */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-2">
                  Eligible Branches / Disciplines
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableBranches.map((b) => {
                    const isChecked = selectedBranches.includes(b);
                    return (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          if (isChecked) {
                            setSelectedBranches(selectedBranches.filter((br) => br !== b));
                          } else {
                            setSelectedBranches([...selectedBranches, b]);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                          isChecked
                            ? "bg-black text-white border-black"
                            : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        {b}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Availability Window */}
            <div className="border-t border-gray-100 pt-6">
              <h3 className="text-sm font-bold text-gray-900 mb-3">Assessment Availability Window</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Start Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-black"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    End Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-black"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-4">
              <button
                onClick={() => {
                  if (!title.trim() || !jobRole.trim()) {
                    setErrorMsg("Please fill in Assessment Title and Job Role.");
                    return;
                  }
                  setErrorMsg("");
                  setStep(2);
                }}
                className="flex items-center gap-2 bg-black hover:bg-gray-800 text-white text-sm font-semibold px-6 py-2.5 rounded-xl transition cursor-pointer shadow-sm"
              >
                <span>Continue to Sections</span>
                <FaArrowRight size={12} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 2: Sections Configuration & Timing */}
        {step === 2 && (
          <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Step 2: Section Architecture & Timing</h2>
                <p className="text-xs text-gray-500 mt-1">
                  Define sequential test sections. Each section has its own timer enforced on the backend.
                </p>
              </div>

              <button
                onClick={handleAddSection}
                className="flex items-center gap-2 bg-black hover:bg-gray-800 text-white text-xs font-semibold px-3.5 py-2 rounded-xl transition cursor-pointer"
              >
                <FaPlus size={10} />
                <span>Add Section</span>
              </button>
            </div>

            {/* Timing Rules Notice */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-xs text-blue-900 flex items-start gap-3">
              <FaShieldAlt size={16} className="text-blue-600 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Authoritative Timing Rules:</p>
                <p className="mt-0.5 text-blue-800">
                  Section durations are strictly enforced by the server clock. Navigation between sections is sequential by default; once a section timer expires, answers are saved and the candidate automatically advances to the next section.
                </p>
              </div>
            </div>

            {/* Sections List */}
            <div className="space-y-4">
              {sections.map((sec, idx) => (
                <div
                  key={idx}
                  className="border border-gray-200 rounded-xl p-5 bg-gray-50/50 hover:border-gray-300 transition"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="font-bold text-sm text-gray-800">
                      Section {idx + 1}
                    </span>
                    {sections.length > 1 && (
                      <button
                        onClick={() => handleRemoveSection(idx)}
                        className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <FaTrash size={11} />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Section Name *
                      </label>
                      <input
                        type="text"
                        value={sec.name}
                        onChange={(e) => handleUpdateSection(idx, "name", e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Duration (Minutes) *
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          min="1"
                          value={sec.durationMinutes}
                          onChange={(e) => handleUpdateSection(idx, "durationMinutes", Number(e.target.value))}
                          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black"
                        />
                        <FaClock size={12} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Section Instructions (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Total 30 MCQs. Negative marking applies."
                        value={sec.instructions}
                        onChange={(e) => handleUpdateSection(idx, "instructions", e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Answer Format *
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateSection(idx, "answerType", "MCQ")}
                          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            sec.answerType === "MCQ"
                              ? "bg-black text-white border-black"
                              : "bg-white text-gray-700 border-gray-300"
                          }`}
                        >
                          <FaListUl size={11} />
                          <span>MCQ</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleUpdateSection(idx, "answerType", "Coding")}
                          className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                            sec.answerType === "Coding"
                              ? "bg-black text-white border-black"
                              : "bg-white text-gray-700 border-gray-300"
                          }`}
                        >
                          <FaCode size={11} />
                          <span>Coding</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-between pt-4 border-t border-gray-100">
              <button
                onClick={() => setStep(1)}
                className="flex items-center gap-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 text-sm font-semibold px-5 py-2.5 rounded-xl transition cursor-pointer"
              >
                <FaArrowLeft size={12} />
                <span>Back</span>
              </button>

              <button
                onClick={() => {
                  if (sections.some((s) => !s.name.trim() || s.durationMinutes < 1)) {
                    setErrorMsg("Please ensure all sections have a valid name and positive duration.");
                    return;
                  }
                  setErrorMsg("");
                  setStep(3);
                }}
                className="flex items-center gap-2 bg-black hover:bg-gray-800 text-white text-sm font-semibold px-6 py-2.5 rounded-xl transition cursor-pointer shadow-sm"
              >
                <span>Continue to Questions</span>
                <FaArrowRight size={12} />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Questions & Question Editors */}
        {step === 3 && (
          <div className="space-y-6">
            {/* Section Tabs */}
            <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm flex items-center gap-2 overflow-x-auto">
              {sections.map((sec, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveSectionIndex(idx)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                    activeSectionIndex === idx
                      ? "bg-black text-white shadow-sm"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  {sec.answerType === "Coding" ? <FaCode size={12} /> : <FaListUl size={12} />}
                  <span>{sec.name || `Section ${idx + 1}`}</span>
                  <span className="opacity-75 text-[10px]">
                    ({questions.filter((q) => q.sectionIndex === idx).length} Qs)
                  </span>
                </button>
              ))}
            </div>

            {/* Questions Container for Active Section */}
            <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-gray-900">
                    Questions for: {currentSection?.name}
                  </h2>
                  <p className="text-xs text-gray-500 mt-1">
                    Format: {currentSection?.answerType} | Duration: {currentSection?.durationMinutes} mins
                  </p>
                </div>

                <button
                  onClick={handleAddQuestion}
                  className="flex items-center gap-2 bg-black hover:bg-gray-800 text-white text-xs font-semibold px-4 py-2 rounded-xl transition cursor-pointer"
                >
                  <FaPlus size={11} />
                  <span>Add {currentSection?.answerType === "Coding" ? "Coding Problem" : "MCQ"}</span>
                </button>
              </div>

              {activeQuestions.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-gray-300 rounded-xl p-6">
                  <p className="text-sm font-semibold text-gray-700">No questions added to this section yet.</p>
                  <p className="text-xs text-gray-400 mt-1">
                    Click "Add {currentSection?.answerType === "Coding" ? "Coding Problem" : "MCQ"}" above to create your first question.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {activeQuestions.map((q, qSubIdx) => (
                    <div
                      key={q.originalIndex}
                      className="border border-gray-200 rounded-2xl p-6 bg-gray-50/40 relative space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-gray-800">
                          #{qSubIdx + 1} - {q.type === "Coding" ? "Coding Problem" : "Multiple Choice Question"}
                        </span>
                        <button
                          onClick={() => handleRemoveQuestion(q.originalIndex)}
                          className="text-red-500 hover:text-red-700 text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <FaTrash size={11} />
                          <span>Delete</span>
                        </button>
                      </div>

                      {/* Common fields: Title & Marks */}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                        <div className="sm:col-span-3">
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Question Title *
                          </label>
                          <input
                            type="text"
                            value={q.title}
                            onChange={(e) => {
                              const updated = [...questions];
                              updated[q.originalIndex].title = e.target.value;
                              setQuestions(updated);
                            }}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Marks *
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={q.marks}
                            onChange={(e) => {
                              const updated = [...questions];
                              updated[q.originalIndex].marks = Number(e.target.value);
                              setQuestions(updated);
                            }}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black"
                          />
                        </div>
                      </div>

                      {/* Problem Statement */}
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                          Problem Statement / Question Text *
                        </label>
                        <textarea
                          rows={3}
                          value={q.statement}
                          onChange={(e) => {
                            const updated = [...questions];
                            updated[q.originalIndex].statement = e.target.value;
                            setQuestions(updated);
                          }}
                          placeholder="Provide the complete problem description..."
                          className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-black"
                        />
                      </div>

                      {/* MCQ Specific Fields */}
                      {q.type === "MCQ" && q.mcqData && (
                        <div className="space-y-4 pt-2">
                          <label className="block text-xs font-semibold text-gray-700">
                            Answer Options (Exactly 4 Options — Select the correct answer)
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {q.mcqData.options.map((opt, optIdx) => (
                              <div
                                key={optIdx}
                                className={`flex items-center gap-2.5 p-3 rounded-xl border bg-white ${
                                  q.mcqData.correctOptionIndex === optIdx
                                    ? "border-green-600 ring-2 ring-green-600/20"
                                    : "border-gray-300"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`correct_opt_${q.originalIndex}`}
                                  checked={q.mcqData.correctOptionIndex === optIdx}
                                  onChange={() => {
                                    const updated = [...questions];
                                    updated[q.originalIndex].mcqData.correctOptionIndex = optIdx;
                                    setQuestions(updated);
                                  }}
                                  className="w-4 h-4 text-green-600 focus:ring-green-500 cursor-pointer"
                                />
                                <span className="text-xs font-bold text-gray-500">
                                  {String.fromCharCode(65 + optIdx)}:
                                </span>
                                <input
                                  type="text"
                                  placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                                  value={opt}
                                  onChange={(e) => {
                                    const updated = [...questions];
                                    updated[q.originalIndex].mcqData.options[optIdx] = e.target.value;
                                    setQuestions(updated);
                                  }}
                                  className="w-full text-xs focus:outline-none"
                                />
                              </div>
                            ))}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Negative Marking (e.g. 0, 0.25, 0.5)
                              </label>
                              <input
                                type="number"
                                step="0.25"
                                min="0"
                                value={q.mcqData.negativeMarks}
                                onChange={(e) => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].mcqData.negativeMarks = Number(e.target.value);
                                  setQuestions(updated);
                                }}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-black"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Internal Review Explanation (Optional)
                              </label>
                              <input
                                type="text"
                                placeholder="Why this option is correct..."
                                value={q.mcqData.explanation}
                                onChange={(e) => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].mcqData.explanation = e.target.value;
                                  setQuestions(updated);
                                }}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-black"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Coding Specific Fields */}
                      {q.type === "Coding" && q.codingData && (
                        <div className="space-y-4 pt-2">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Input Format
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. Two space-separated integers A and B"
                                value={q.codingData.inputFormat}
                                onChange={(e) => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].codingData.inputFormat = e.target.value;
                                  setQuestions(updated);
                                }}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-black"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Output Format
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. A single integer sum"
                                value={q.codingData.outputFormat}
                                onChange={(e) => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].codingData.outputFormat = e.target.value;
                                  setQuestions(updated);
                                }}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-black"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Constraints
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. 1 <= A, B <= 10^5"
                                value={q.codingData.constraints}
                                onChange={(e) => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].codingData.constraints = e.target.value;
                                  setQuestions(updated);
                                }}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-black"
                              />
                            </div>
                          </div>

                          {/* Visible / Sample Test Cases */}
                          <div className="border border-gray-200 rounded-xl p-4 bg-white space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-gray-900">
                                Visible Sample Test Cases (Minimum 2 required)
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].codingData.sampleCases.push({
                                    input: "",
                                    output: "",
                                    explanation: "",
                                  });
                                  setQuestions(updated);
                                }}
                                className="text-xs font-semibold text-black hover:underline cursor-pointer"
                              >
                                + Add Sample Case
                              </button>
                            </div>

                            {q.codingData.sampleCases.map((sc, scIdx) => (
                              <div key={scIdx} className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-gray-50 p-2.5 rounded-lg text-xs">
                                <input
                                  type="text"
                                  placeholder="Sample Input"
                                  value={sc.input}
                                  onChange={(e) => {
                                    const updated = [...questions];
                                    updated[q.originalIndex].codingData.sampleCases[scIdx].input = e.target.value;
                                    setQuestions(updated);
                                  }}
                                  className="px-2.5 py-1.5 bg-white border border-gray-300 rounded"
                                />
                                <input
                                  type="text"
                                  placeholder="Expected Output"
                                  value={sc.output}
                                  onChange={(e) => {
                                    const updated = [...questions];
                                    updated[q.originalIndex].codingData.sampleCases[scIdx].output = e.target.value;
                                    setQuestions(updated);
                                  }}
                                  className="px-2.5 py-1.5 bg-white border border-gray-300 rounded"
                                />
                                <input
                                  type="text"
                                  placeholder="Explanation"
                                  value={sc.explanation}
                                  onChange={(e) => {
                                    const updated = [...questions];
                                    updated[q.originalIndex].codingData.sampleCases[scIdx].explanation = e.target.value;
                                    setQuestions(updated);
                                  }}
                                  className="px-2.5 py-1.5 bg-white border border-gray-300 rounded"
                                />
                              </div>
                            ))}
                          </div>

                          {/* Hidden Evaluation Test Cases */}
                          <div className="border border-gray-200 rounded-xl p-4 bg-white space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold text-gray-900">
                                Hidden Evaluation Cases (Protected - Never revealed to students)
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].codingData.hiddenTestCases.push({
                                    input: "",
                                    output: "",
                                  });
                                  setQuestions(updated);
                                }}
                                className="text-xs font-semibold text-black hover:underline cursor-pointer"
                              >
                                + Add Hidden Case
                              </button>
                            </div>

                            {q.codingData.hiddenTestCases.map((hc, hcIdx) => (
                              <div key={hcIdx} className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-gray-50 p-2.5 rounded-lg text-xs">
                                <input
                                  type="text"
                                  placeholder="Hidden Input Data"
                                  value={hc.input}
                                  onChange={(e) => {
                                    const updated = [...questions];
                                    updated[q.originalIndex].codingData.hiddenTestCases[hcIdx].input = e.target.value;
                                    setQuestions(updated);
                                  }}
                                  className="px-2.5 py-1.5 bg-white border border-gray-300 rounded font-mono"
                                />
                                <input
                                  type="text"
                                  placeholder="Expected Output"
                                  value={hc.output}
                                  onChange={(e) => {
                                    const updated = [...questions];
                                    updated[q.originalIndex].codingData.hiddenTestCases[hcIdx].output = e.target.value;
                                    setQuestions(updated);
                                  }}
                                  className="px-2.5 py-1.5 bg-white border border-gray-300 rounded font-mono"
                                />
                              </div>
                            ))}
                          </div>

                          {/* Execution Limits & Languages */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                                CPU Timeout (Sec)
                              </label>
                              <input
                                type="number"
                                min="1"
                                max="10"
                                value={q.codingData.timeLimitSeconds}
                                onChange={(e) => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].codingData.timeLimitSeconds = Number(e.target.value);
                                  setQuestions(updated);
                                }}
                                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                                Memory Limit (MB)
                              </label>
                              <input
                                type="number"
                                min="64"
                                max="1024"
                                value={q.codingData.memoryLimitMB}
                                onChange={(e) => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].codingData.memoryLimitMB = Number(e.target.value);
                                  setQuestions(updated);
                                }}
                                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                                Question Timer (Mins)
                              </label>
                              <input
                                type="number"
                                min="1"
                                value={q.codingData.questionTimerMinutes || ""}
                                onChange={(e) => {
                                  const updated = [...questions];
                                  updated[q.originalIndex].codingData.questionTimerMinutes = e.target.value ? Number(e.target.value) : undefined;
                                  setQuestions(updated);
                                }}
                                placeholder="Optional"
                                className="w-full px-2.5 py-1.5 bg-white border border-gray-300 rounded text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                                Languages
                              </label>
                              <span className="text-[11px] text-gray-500 block pt-1">
                                Java, Python, C++, JS
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Action Controls & Publish Card */}
              <div className="border-t border-gray-200 pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <button
                  onClick={() => setStep(2)}
                  className="flex items-center gap-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 text-sm font-semibold px-5 py-2.5 rounded-xl transition cursor-pointer"
                >
                  <FaArrowLeft size={12} />
                  <span>Back to Sections</span>
                </button>

                <div className="flex flex-col sm:flex-row items-center gap-3">
                  <span className="text-xs text-gray-500">
                    Wallet Balance: <strong>₹{walletBalance}</strong> (₹100 required to publish)
                  </span>

                  <button
                    onClick={handlePublish}
                    disabled={publishing}
                    className="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white font-bold text-sm px-7 py-3 rounded-xl transition cursor-pointer shadow-md flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <FaCheckCircle size={15} />
                    <span>{publishing ? "Publishing & Deducting ₹100..." : "Publish Assessment (₹100)"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default AssessmentCreator;
