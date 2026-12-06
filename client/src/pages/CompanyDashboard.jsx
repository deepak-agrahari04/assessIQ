import React, { useEffect, useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
  FaWallet,
  FaPlus,
  FaHistory,
  FaCalendarAlt,
  FaUsers,
  FaCheckCircle,
  FaEdit,
  FaLayerGroup,
  FaClock,
  FaRobot,
} from "react-icons/fa";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import axios from "axios";
import { serverUrl } from "../App";
import { setUserData } from "../redux/userSlice";

function CompanyDashboard() {
  const { userData } = useSelector((state) => state.user);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [assessments, setAssessments] = useState([]);
  const [aiInterviews, setAiInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [publishingId, setPublishingId] = useState(null);

  const fetchAssessments = async () => {
    try {
      setLoading(true);
      const [assessRes, aiRes] = await Promise.all([
        axios.get(`${serverUrl}/api/assessment`, { withCredentials: true }),
        axios.get(`${serverUrl}/api/ai-interview/company/list`, { withCredentials: true }).catch(() => null),
      ]);
      if (assessRes.data?.assessments) {
        setAssessments(assessRes.data.assessments);
      }
      if (aiRes?.data?.interviews) {
        setAiInterviews(aiRes.data.interviews);
      }
    } catch (error) {
      console.error("Error fetching assessments:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!userData && !loading) {
      navigate("/");
    }
  }, [userData, loading, navigate]);

  useEffect(() => {
    if (userData) {
      fetchAssessments();
    } else {
      setLoading(false);
    }
  }, [userData]);

  const walletBalance = userData?.walletBalance ?? userData?.credits ?? 0;

  const handlePublishDirect = async (assessmentId) => {
    if (walletBalance < 100) {
      alert("Insufficient wallet balance. ₹100 required to publish an assessment. Please add money via Razorpay.");
      navigate("/pricing");
      return;
    }

    if (!window.confirm("Publishing will deduct ₹100 from your company wallet. Proceed?")) {
      return;
    }

    setPublishingId(assessmentId);
    try {
      const res = await axios.post(
        `${serverUrl}/api/assessment/${assessmentId}/publish`,
        {},
        { withCredentials: true }
      );

      if (res.data?.success) {
        alert("Assessment published successfully!");
        if (typeof res.data.walletBalance === "number") {
          dispatch(setUserData({ ...userData, walletBalance: res.data.walletBalance }));
        }
        fetchAssessments();
      }
    } catch (err) {
      console.error("Publish error:", err);
      alert(err.response?.data?.message || "Failed to publish assessment.");
    } finally {
      setPublishingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Header with Balance & Key Actions */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-gray-200 shadow-sm mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Welcome, {userData?.name || "Company Admin"}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Manage your recruitment assessments, candidate invitations, and shortlisting.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {/* Wallet Balance Display */}
            <div className="flex items-center gap-3 bg-gray-50 border border-gray-200 px-4 py-2.5 rounded-xl">
              <div className="w-8 h-8 rounded-lg bg-black text-white flex items-center justify-center">
                <FaWallet size={14} />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-gray-400">
                  Wallet Balance
                </p>
                <p className="text-base font-bold text-gray-900">
                  ₹{walletBalance}
                </p>
              </div>
              <button
                onClick={() => navigate("/pricing")}
                className="ml-2 text-xs font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
              >
                Add Money
              </button>
            </div>

            {/* Action Buttons */}
            <button
              onClick={() => navigate("/create-assessment")}
              className="flex items-center gap-2 bg-black hover:bg-gray-800 text-white font-medium text-sm px-4 py-2.5 rounded-xl transition cursor-pointer shadow-sm"
            >
              <FaPlus size={13} />
              <span>Create Assessment</span>
            </button>

            <button
              onClick={() => navigate("/ai-interview/create")}
              className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-sm px-4 py-2.5 rounded-xl transition cursor-pointer shadow-sm"
            >
              <FaRobot size={14} />
              <span>Create AI Interview</span>
            </button>

            <button
              onClick={() => navigate("/history")}
              className="flex items-center gap-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 font-medium text-sm px-4 py-2.5 rounded-xl transition cursor-pointer"
            >
              <FaHistory size={13} />
              <span>AI Interviews</span>
            </button>
          </div>
        </div>

        {/* Assessments List Section */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">
            Company Assessments
          </h2>
          <span className="text-xs text-gray-500">
            {assessments.length} assessment{assessments.length === 1 ? "" : "s"}
          </span>
        </div>

        {loading ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-gray-200">
            <p className="text-sm text-gray-500">Loading assessments...</p>
          </div>
        ) : assessments.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-gray-300 p-8">
            <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
              <FaCalendarAlt size={20} />
            </div>
            <h3 className="text-base font-semibold text-gray-800 mb-1">
              No assessments created yet
            </h3>
            <p className="text-sm text-gray-500 max-w-sm mx-auto mb-6">
              Create your first online recruitment assessment with coding problems or technical MCQs.
            </p>
            <button
              onClick={() => navigate("/create-assessment")}
              className="inline-flex items-center gap-2 bg-black text-white text-sm font-medium px-4 py-2 rounded-xl hover:bg-gray-800 transition cursor-pointer"
            >
              <FaPlus size={12} />
              <span>Create New Assessment</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {assessments.map((item) => (
              <div
                key={item._id}
                className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <h3 className="font-bold text-gray-900 text-base leading-snug">
                      {item.title}
                    </h3>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                        item.status === "Published" || item.status === "Active"
                          ? "bg-green-100 text-green-800"
                          : item.status === "Draft"
                          ? "bg-yellow-100 text-yellow-800"
                          : "bg-gray-100 text-gray-700"
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>

                  <p className="text-xs text-gray-500 font-medium mb-3">
                    Role: <span className="text-gray-800">{item.jobRole}</span>
                  </p>

                  <div className="text-xs text-gray-500 space-y-1.5 mb-4">
                    <p className="flex items-center gap-2">
                      <FaLayerGroup size={12} className="text-gray-400" />
                      <span>{item.sections?.length || 0} Sections</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <FaUsers size={12} className="text-gray-400" />
                      <span>{item.candidateCount || 0} Invited Candidates</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <FaCheckCircle size={12} className="text-gray-400" />
                      <span>{item.completedCount || 0} Completed Submissions</span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                  <span className="text-gray-400">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>

                  <div className="flex items-center gap-2">
                    {item.status === "Draft" ? (
                      <>
                        <button
                          onClick={() => navigate(`/create-assessment/${item._id}`)}
                          className="flex items-center gap-1 font-semibold text-gray-700 hover:text-black py-1 px-2 rounded hover:bg-gray-100 transition cursor-pointer"
                        >
                          <FaEdit size={11} />
                          <span>Edit</span>
                        </button>
                        <button
                          onClick={() => handlePublishDirect(item._id)}
                          disabled={publishingId === item._id}
                          className="font-bold text-white bg-green-600 hover:bg-green-700 py-1 px-2.5 rounded-lg transition cursor-pointer text-[11px]"
                        >
                          {publishingId === item._id ? "Publishing..." : "Publish (₹100)"}
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => navigate(`/assessment/${item._id}`)}
                        className="font-semibold text-black hover:underline cursor-pointer"
                      >
                        Manage →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* AI Interviews Section */}
        <div className="mt-12 mb-6 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <h2 className="text-lg font-bold text-gray-900">AI Interviews</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-semibold">
              Voice &amp; Webcam
            </span>
          </div>
          <button
            onClick={() => navigate("/history")}
            className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
          >
            View All ({aiInterviews.length}) →
          </button>
        </div>

        {aiInterviews.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-indigo-200 p-8">
            <div className="w-12 h-12 bg-indigo-50 rounded-full flex items-center justify-center mx-auto mb-3 text-indigo-600">
              <FaRobot size={20} />
            </div>
            <h3 className="text-base font-semibold text-gray-800 mb-1">
              No AI Interviews created yet
            </h3>
            <p className="text-sm text-gray-500 max-w-md mx-auto mb-5">
              Set up automated technical voice interviews with dynamic follow-up questions and AI evaluation reports.
            </p>
            <button
              onClick={() => navigate("/ai-interview/create")}
              className="inline-flex items-center gap-2 bg-indigo-600 text-white text-sm font-medium px-4 py-2 rounded-xl hover:bg-indigo-700 transition cursor-pointer"
            >
              <FaPlus size={12} />
              <span>Create AI Interview</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {aiInterviews.slice(0, 6).map((iv) => (
              <div
                key={iv._id}
                className="bg-white rounded-2xl border border-indigo-100 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <h3 className="font-bold text-gray-900 text-base leading-snug">{iv.title}</h3>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                        iv.status === "Published"
                          ? "bg-green-100 text-green-800"
                          : "bg-yellow-100 text-yellow-800"
                      }`}
                    >
                      {iv.status}
                    </span>
                  </div>
                  <p className="text-xs text-indigo-600 font-medium mb-3">Role: {iv.jobRole}</p>
                  <div className="text-xs text-gray-500 space-y-1.5 mb-4">
                    <p className="flex items-center gap-2">
                      <FaClock size={12} className="text-gray-400" />
                      <span>{iv.durationMinutes} min · {iv.numberOfQuestions} questions · {iv.difficulty}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <FaUsers size={12} className="text-gray-400" />
                      <span>{iv.candidateCount || 0} Invited Candidates</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <FaCheckCircle size={12} className="text-gray-400" />
                      <span>{iv.completedCount || 0} Completed Interviews</span>
                    </p>
                  </div>
                </div>
                <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                  <button
                    onClick={() => navigate(`/ai-interview/${iv._id}`)}
                    className="font-semibold text-gray-700 hover:text-black cursor-pointer"
                  >
                    Configure / Invite
                  </button>
                  {iv.status === "Published" && (
                    <button
                      onClick={() => navigate(`/ai-interview/${iv._id}/candidates`)}
                      className="font-semibold text-indigo-600 hover:underline cursor-pointer"
                    >
                      Candidates &amp; Reports →
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default CompanyDashboard;
