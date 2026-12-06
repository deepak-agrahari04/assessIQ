import { Route, Routes } from "react-router-dom";
import Home from "./pages/Home.jsx";
import Auth from "./pages/Auth.jsx";
import CompanyDashboard from "./pages/CompanyDashboard.jsx";
import AssessmentCreator from "./pages/AssessmentCreator.jsx";
import AssessmentDetail from "./pages/AssessmentDetail.jsx";
import InterviewHistory from "./pages/InterviewHistory.jsx";
import Pricing from "./pages/Pricing.jsx";
import CandidatePortal from "./pages/CandidatePortal.jsx";
import AIInterviewHistory from "./pages/AIInterviewHistory.jsx";
import AIInterviewSetup from "./pages/AIInterviewSetup.jsx";
import AIInterviewJoin from "./pages/AIInterviewJoin.jsx";
import AIInterviewRoom from "./pages/AIInterviewRoom.jsx";
import AIInterviewReport from "./pages/AIInterviewReport.jsx";
import AIInterviewCandidates from "./pages/AIInterviewCandidates.jsx";
import AIInterviewCandidateDashboard from "./pages/AIInterviewCandidateDashboard.jsx";
import { useEffect } from "react";
import axios from "axios";
import { useDispatch } from "react-redux";
import { setUserData } from "./redux/userSlice.js";

import { serverUrl } from "./utils/api.js";

export { serverUrl };

function App() {
  const dispatch = useDispatch();

  useEffect(() => {
    const fetchCurrentCompany = async () => {
      try {
        const result = await axios.get(`${serverUrl}/api/auth/me`, {
          withCredentials: true,
        });
        if (result.data?.company) {
          dispatch(setUserData(result.data.company));
        } else if (result.data) {
          dispatch(setUserData(result.data));
        }
      } catch (error) {
        try {
          const fallback = await axios.get(
            `${serverUrl}/api/user/current-user`,
            { withCredentials: true }
          );
          dispatch(setUserData(fallback.data));
        } catch {
          dispatch(setUserData(null));
        }
      }
    };

    fetchCurrentCompany();
  }, [dispatch]);

  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/dashboard" element={<CompanyDashboard />} />
      <Route path="/create-assessment" element={<AssessmentCreator />} />
      <Route path="/create-assessment/:id" element={<AssessmentCreator />} />
      <Route path="/assessment/:id" element={<AssessmentDetail />} />
      <Route path="/history" element={<AIInterviewHistory />} />
      <Route path="/pricing" element={<Pricing />} />
      <Route path="/portal" element={<CandidatePortal />} />
      {/* AI Interview Routes */}
      <Route path="/ai-interview/create" element={<AIInterviewSetup />} />
      <Route path="/ai-interview/:id/candidates" element={<AIInterviewCandidates />} />
      <Route path="/ai-interview/:id" element={<AIInterviewSetup />} />
      <Route path="/ai-interview/join/:token" element={<AIInterviewJoin />} />
      <Route path="/ai-interview/candidate" element={<AIInterviewCandidateDashboard />} />
      <Route path="/ai-interview/room/:token/:sessionId" element={<AIInterviewRoom />} />
      <Route path="/ai-interview/report/:sessionId" element={<AIInterviewReport />} />
    </Routes>
  );
}

export default App;
