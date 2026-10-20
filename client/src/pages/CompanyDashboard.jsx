import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { FaWallet, FaPlus, FaHistory, FaCalendarAlt, FaUsers, FaCheckCircle } from "react-icons/fa";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import axios from "axios";
import { serverUrl } from "../App";

function CompanyDashboard() {
  const { userData } = useSelector((state) => state.user);
  const navigate = useNavigate();
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // If not authenticated, redirect to home
    if (!userData && !loading) {
      navigate("/");
    }
  }, [userData, loading, navigate]);

  useEffect(() => {
    const fetchAssessments = async () => {
      try {
        setLoading(true);
        // Will be populated in Phase 3
        setAssessments([]);
      } catch (error) {
        console.error("Error fetching assessments:", error);
      } finally {
        setLoading(false);
      }
    };

    if (userData) {
      fetchAssessments();
    } else {
      setLoading(false);
    }
  }, [userData]);

  const walletBalance = userData?.walletBalance ?? userData?.credits ?? 0;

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
              onClick={() => {
                if (walletBalance < 100) {
                  alert("Minimum balance of ₹100 required to create an assessment. Please add money to your wallet.");
                  navigate("/pricing");
                } else {
                  navigate("/create-assessment");
                }
              }}
              className="flex items-center gap-2 bg-black hover:bg-gray-800 text-white font-medium text-sm px-4 py-2.5 rounded-xl transition cursor-pointer shadow-sm"
            >
              <FaPlus size={13} />
              <span>Create Assessment</span>
            </button>

            <button
              onClick={() => navigate("/history")}
              className="flex items-center gap-2 bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 font-medium text-sm px-4 py-2.5 rounded-xl transition cursor-pointer"
            >
              <FaHistory size={13} />
              <span>History</span>
            </button>
          </div>
        </div>

        {/* Assessments List Section */}
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">
            Previous Assessments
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
              onClick={() => {
                if (walletBalance < 100) {
                  alert("Minimum balance of ₹100 required to create an assessment. Please add money to your wallet.");
                  navigate("/pricing");
                } else {
                  navigate("/create-assessment");
                }
              }}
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
                className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm hover:shadow transition"
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <h3 className="font-bold text-gray-900 text-base truncate">
                    {item.title}
                  </h3>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                      item.status === "Active"
                        ? "bg-green-100 text-green-700"
                        : item.status === "Draft"
                        ? "bg-yellow-100 text-yellow-700"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                <div className="text-xs text-gray-500 space-y-1.5 mb-4">
                  <p className="flex items-center gap-2">
                    <FaUsers size={12} className="text-gray-400" />
                    <span>{item.candidateCount || 0} Invited Candidates</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <FaCheckCircle size={12} className="text-gray-400" />
                    <span>{item.completedCount || 0} Completed</span>
                  </p>
                </div>

                <div className="pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                  <span className="text-gray-400">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                  <button
                    onClick={() => navigate(`/assessment/${item._id}`)}
                    className="font-medium text-black hover:underline"
                  >
                    Manage →
                  </button>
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
