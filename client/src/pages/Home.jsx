import React, { useState } from "react";
import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { FaPlusCircle, FaHistory, FaArrowRight, FaRobot } from "react-icons/fa";
import Navbar from "../components/Navbar.jsx";
import Footer from "../components/Footer.jsx";
import AuthModel from "../components/AuthModel.jsx";

function Home() {
  const { userData } = useSelector((state) => state.user);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [targetRouteAfterAuth, setTargetRouteAfterAuth] = useState(null);
  const navigate = useNavigate();

  const handleCardClick = (targetRoute) => {
    if (userData) {
      navigate(targetRoute);
    } else {
      setTargetRouteAfterAuth(targetRoute);
      setShowAuthModal(true);
    }
  };

  const handleAuthSuccess = () => {
    setShowAuthModal(false);
    if (targetRouteAfterAuth) {
      navigate(targetRouteAfterAuth);
    } else {
      navigate("/dashboard");
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col">
      <Navbar />

      <main className="flex-1 flex flex-col justify-center max-w-5xl mx-auto px-4 sm:px-6 py-12 md:py-20 w-full">
        {/* Minimal Hero Header */}
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-block px-3 py-1 bg-gray-100 text-gray-700 text-xs font-semibold uppercase tracking-wider rounded-full mb-3 border border-gray-200">
            Recruitment Screening Platform
          </span>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900 tracking-tight leading-tight">
            Company-Based Assessments & AI Interviews
          </h1>
          <p className="mt-3 text-base text-gray-600">
            Create coding & MCQ assessments with proctoring, conduct automated voice & webcam AI interviews, and review candidate reports to shortlist top talent.
          </p>
        </div>

        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto w-full">
          {/* Card 1: Create Assessment */}
          <div
            onClick={() => handleCardClick("/dashboard")}
            className="group bg-white rounded-2xl p-8 border border-gray-200 shadow-sm hover:shadow-md hover:border-black transition duration-200 cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 bg-black text-white rounded-xl flex items-center justify-center mb-5 group-hover:scale-105 transition">
                <FaPlusCircle size={22} />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">
                Manage Assessment
              </h2>
              <p className="text-gray-600 text-sm leading-relaxed mb-6">
                Create and manage company assessments. Configure custom sections, MCQ questions, and multi-language coding problems.
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-black group-hover:gap-3 transition">
              <span>{userData ? "Manage Assessments & Results" : "Sign In to Create"}</span>
              <FaArrowRight size={14} />
            </div>
          </div>

          {/* Card 2: AI Interview */}
          <div
            onClick={() => handleCardClick("/history")}
            className="group bg-white rounded-2xl p-8 border border-gray-200 shadow-sm hover:shadow-md hover:border-black transition duration-200 cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="w-12 h-12 bg-black text-white rounded-xl flex items-center justify-center mb-5 group-hover:scale-105 transition">
                <FaRobot size={22} />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">
                AI Interview
              </h2>
              <p className="text-gray-600 text-sm leading-relaxed mb-6">
                Conduct automated AI voice interviews. The AI asks questions, evaluates answers, and generates detailed performance reports.
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-black group-hover:gap-3 transition">
              <span>{userData ? "Manage AI Interviews" : "Sign In to Start"}</span>
              <FaArrowRight size={14} />
            </div>
          </div>

         
        </div>
      </main>

      <Footer />

      {showAuthModal && (
        <AuthModel
          onClose={() => setShowAuthModal(false)}
          onSuccess={handleAuthSuccess}
        />
      )}
    </div>
  );
}

export default Home;
