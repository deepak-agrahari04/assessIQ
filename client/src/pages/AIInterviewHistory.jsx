import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";

import { serverUrl } from "../utils/api.js";

const API = `${serverUrl}/api/ai-interview`;

const statusColors = {
  Draft: "bg-yellow-100 text-yellow-700",
  Published: "bg-green-100 text-green-700",
  Archived: "bg-gray-100 text-gray-600",
};

const diffColors = {
  Easy: "bg-green-50 text-green-700",
  Medium: "bg-amber-50 text-amber-700",
  Hard: "bg-red-50 text-red-700",
};

export default function AIInterviewHistory() {
  const navigate = useNavigate();
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    axios
      .get(`${API}/company/list`, { withCredentials: true })
      .then((r) => setInterviews(r.data.interviews || []))
      .catch((err) => {
        if (err.response?.status === 401 || err.response?.status === 403) {
          setError("Please sign in as a company to view this page.");
        } else {
          setError("Failed to load AI interviews.");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-gray-600">Loading AI Interviews...</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate("/")} className="text-gray-500 hover:text-gray-700">←</button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">AI Interviews</h1>
            <p className="text-sm text-gray-500">Create and manage AI-conducted interviews</p>
          </div>
        </div>
        <button
          onClick={() => navigate("/ai-interview/create")}
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium flex items-center gap-2"
        >
          + Create Interview
        </button>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 mb-6">{error}</div>
        )}

        {!error && interviews.length === 0 ? (
          <div className="bg-white rounded-2xl border p-16 text-center">
            <div className="text-6xl mb-5">🤖</div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">No AI Interviews Yet</h3>
            <p className="text-gray-500 mb-6 max-w-sm mx-auto">
              Create your first AI interview to automatically conduct, evaluate, and report on candidate interviews.
            </p>
            <button
              onClick={() => navigate("/ai-interview/create")}
              className="px-6 py-3 bg-indigo-600 text-white rounded-xl font-semibold hover:bg-indigo-700"
            >
              Create Your First AI Interview
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {interviews.map((iv) => (
              <div
                key={iv._id}
                className="bg-white rounded-xl border hover:border-indigo-300 hover:shadow-md transition-all p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-bold text-gray-900 text-lg">{iv.title}</h3>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${statusColors[iv.status]}`}>
                        {iv.status}
                      </span>
                      <span className={`text-xs px-2 py-0.5 rounded-full ${diffColors[iv.difficulty]}`}>
                        {iv.difficulty}
                      </span>
                    </div>
                    <p className="text-indigo-600 font-medium text-sm mb-3">{iv.jobRole}</p>

                    <div className="flex flex-wrap gap-4 text-sm text-gray-500">
                      <span>⏱ {iv.durationMinutes} min</span>
                      <span>❓ {iv.numberOfQuestions} questions</span>
                      <span>🎓 {iv.experienceLevel}</span>
                      <span>👥 {iv.candidateCount || 0} invited</span>
                      <span>✅ {iv.completedCount || 0} completed</span>
                    </div>

                    {iv.requiredSkills?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {iv.requiredSkills.slice(0, 5).map((s, i) => (
                          <span key={i} className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-xs">{s}</span>
                        ))}
                        {iv.requiredSkills.length > 5 && (
                          <span className="px-2 py-0.5 bg-gray-100 text-gray-500 rounded-md text-xs">+{iv.requiredSkills.length - 5} more</span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-2 flex-shrink-0">
                    <Link
                      to={`/ai-interview/${iv._id}`}
                      className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 text-center"
                    >
                      Edit
                    </Link>
                    {iv.status === "Published" && (
                      <Link
                        to={`/ai-interview/${iv._id}/candidates`}
                        className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700 text-center"
                      >
                        Candidates
                      </Link>
                    )}
                  </div>
                </div>

                {/* Progress bar */}
                {iv.candidateCount > 0 && (
                  <div className="mt-4 pt-4 border-t">
                    <div className="flex justify-between text-xs text-gray-500 mb-1.5">
                      <span>Completion Rate</span>
                      <span>{iv.completedCount}/{iv.candidateCount}</span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-1.5">
                      <div
                        className="bg-indigo-500 h-1.5 rounded-full"
                        style={{ width: `${iv.candidateCount ? (iv.completedCount / iv.candidateCount) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
