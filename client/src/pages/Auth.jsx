import React, { useState } from "react";
import { FaBuilding } from "react-icons/fa";
import { FcGoogle } from "react-icons/fc";
import { signInWithGoogle } from "../utils/firebase";
import { useDispatch } from "react-redux";
import axios from "axios";
import { serverUrl } from "../App";
import { setUserData } from "../redux/userSlice";

function Auth({ isModel = false, onSuccess = null }) {
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleGoogleAuth = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const response = await signInWithGoogle();
      const user = response.user;

      // Extract cryptographic Firebase ID token
      const idToken = await user.getIdToken();

      const result = await axios.post(
        `${serverUrl}/api/auth/google`,
        {
          idToken,
          name: user.displayName,
          email: user.email,
        },
        { withCredentials: true }
      );

      const companyData = result.data.company || result.data;
      dispatch(setUserData(companyData));

      if (onSuccess) {
        onSuccess(companyData);
      }
    } catch (error) {
      console.error("Google authentication error:", error);
      if (error.code === "auth/unauthorized-domain") {
        setErrorMsg(`Google sign-in is disabled for ${window.location.hostname}. Ask the project administrator to add this hostname to Firebase Authentication’s authorized domains.`);
      } else {
        setErrorMsg(error.response?.data?.message || error.message || "Authentication failed. Please try again.");
      }
      dispatch(setUserData(null));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className={`w-full ${
        isModel
          ? "py-2"
          : "min-h-screen bg-[#f8fafc] flex items-center justify-center px-6 py-20"
      }`}
    >
      <div
        className={`w-full ${
          isModel
            ? "max-w-md p-8 rounded-2xl"
            : "max-w-lg p-10 rounded-2xl"
        } bg-white shadow-xl border border-gray-200`}
      >
        <div className="flex items-center justify-center gap-3 mb-6">
          <div className="bg-black text-white p-2.5 rounded-xl">
            <FaBuilding size={18} />
          </div>
          <h2 className="font-bold text-xl text-gray-900 tracking-tight">
            InterviewIQ
          </h2>
        </div>

        <h1 className="text-2xl font-semibold mb-2 text-center text-gray-900">
          Company Sign In
        </h1>
        <p className="text-center text-gray-500 text-sm leading-relaxed mb-6">
          Sign in with your company Google account to create assessments, invite candidates, and evaluate recruitment screening results.
        </p>

        {errorMsg && (
          <div className="mb-5 p-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg text-center">
            {errorMsg}
          </div>
        )}

        <button
          onClick={handleGoogleAuth}
          disabled={loading}
          className="w-full flex items-center justify-center gap-3 bg-white hover:bg-gray-50 text-gray-800 font-medium py-3 px-4 border border-gray-300 rounded-xl shadow-sm transition disabled:opacity-60 cursor-pointer"
        >
          <FcGoogle size={22} />
          <span>{loading ? "Signing in..." : "Continue with Google"}</span>
        </button>

        <p className="mt-6 text-center text-xs text-gray-400">
          Protected by enterprise-grade assessment authentication.
        </p>
      </div>
    </div>
  );
}

export default Auth;
