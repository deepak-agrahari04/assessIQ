import React, { useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { FaBuilding, FaWallet, FaUserTie } from "react-icons/fa";
import { HiOutlineLogout } from "react-icons/hi";
import { useNavigate, Link } from "react-router-dom";
import axios from "axios";
import { serverUrl } from "../App";
import { setUserData } from "../redux/userSlice";
import AuthModel from "./AuthModel";

function Navbar() {
  const [showWalletPopup, setShowWalletPopup] = useState(false);
  const [showUserPopup, setShowUserPopup] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const navigate = useNavigate();
  const { userData } = useSelector((state) => state.user);
  const dispatch = useDispatch();

  const handleLogout = async () => {
    try {
      await axios.get(`${serverUrl}/api/auth/logout`, {
        withCredentials: true,
      });
      dispatch(setUserData(null));
      setShowWalletPopup(false);
      setShowUserPopup(false);
      navigate("/");
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const walletBalance = userData?.walletBalance ?? userData?.credits ?? 0;

  return (
    <>
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          {/* Logo & Platform Name */}
          <Link to="/" className="flex items-center gap-3 group">
            <div className="bg-black text-white p-2 rounded-xl group-hover:bg-gray-800 transition">
              <FaBuilding size={16} />
            </div>
            <div className="flex flex-col">
              <span className="font-bold text-lg text-gray-900 tracking-tight leading-tight">
                InterviewIQ
              </span>
              <span className="text-[10px] text-gray-500 font-medium tracking-wide uppercase">
                Assessment Platform
              </span>
            </div>
          </Link>

          {/* Right Action / Profile Controls */}
          <div className="flex items-center gap-4">
            {userData ? (
              <>
                {/* Wallet Balance Pill */}
                <div className="relative">
                  <button
                    onClick={() => {
                      setShowWalletPopup(!showWalletPopup);
                      setShowUserPopup(false);
                    }}
                    className="flex items-center gap-2 px-3.5 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-full text-sm font-medium border border-gray-200 transition cursor-pointer"
                  >
                    <FaWallet className="text-gray-600" size={13} />
                    <span>₹{walletBalance}</span>
                  </button>

                  {showWalletPopup && (
                    <div className="absolute right-0 mt-2 w-64 bg-white shadow-xl border border-gray-200 rounded-xl p-4 z-50">
                      <p className="text-xs text-gray-500 uppercase tracking-wider font-semibold mb-1">
                        Company Credit Wallet
                      </p>
                      <p className="text-lg font-bold text-gray-900 mb-2">
                        Available Balance: ₹{walletBalance}
                      </p>
                      <p className="text-xs text-gray-500 mb-3">
                        Each new assessment creation consumes ₹100.
                      </p>
                      <button
                        onClick={() => {
                          setShowWalletPopup(false);
                          navigate("/pricing");
                        }}
                        className="w-full bg-black hover:bg-gray-800 text-white py-2 rounded-lg text-xs font-medium transition cursor-pointer"
                      >
                        Add Money via Razorpay
                      </button>
                    </div>
                  )}
                </div>

                {/* Company Profile Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => {
                      setShowUserPopup(!showUserPopup);
                      setShowWalletPopup(false);
                    }}
                    className="flex items-center justify-center w-9 h-9 bg-black text-white rounded-full font-semibold text-sm hover:bg-gray-800 transition cursor-pointer"
                    title={userData.name}
                  >
                    {userData.name ? userData.name.slice(0, 1).toUpperCase() : <FaUserTie size={14} />}
                  </button>

                  {showUserPopup && (
                    <div className="absolute right-0 mt-2 w-56 bg-white shadow-xl border border-gray-200 rounded-xl p-3 z-50">
                      <div className="px-2 py-1.5 border-b border-gray-100 mb-1">
                        <p className="text-sm font-semibold text-gray-900 truncate">
                          {userData.name}
                        </p>
                        <p className="text-xs text-gray-500 truncate">
                          {userData.email}
                        </p>
                      </div>

                      <button
                        onClick={() => {
                          setShowUserPopup(false);
                          navigate("/dashboard");
                        }}
                        className="w-full text-left px-2 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 rounded-md transition"
                      >
                        Company Dashboard
                      </button>

                      <button
                        onClick={() => {
                          setShowUserPopup(false);
                          navigate("/history");
                        }}
                        className="w-full text-left px-2 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 rounded-md transition"
                      >
                        Assessment History
                      </button>

                      <div className="border-t border-gray-100 mt-1 pt-1">
                        <button
                          onClick={handleLogout}
                          className="w-full text-left px-2 py-2 text-xs font-medium text-red-600 hover:bg-red-50 rounded-md transition flex items-center gap-2 cursor-pointer"
                        >
                          <HiOutlineLogout size={14} />
                          <span>Logout</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <button
                onClick={() => setShowAuth(true)}
                className="bg-black hover:bg-gray-800 text-white text-sm font-medium px-4 py-2 rounded-xl transition cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {showAuth && <AuthModel onClose={() => setShowAuth(false)} />}
    </>
  );
}

export default Navbar;
