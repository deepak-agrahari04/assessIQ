import React, { useState, useEffect } from "react";
import { FaArrowLeft, FaWallet, FaCheckCircle, FaHistory, FaPlus, FaShieldAlt } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { serverUrl } from "../App";
import { useDispatch, useSelector } from "react-redux";
import { setUserData } from "../redux/userSlice";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

function Pricing() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { userData } = useSelector((state) => state.user);

  const [customAmount, setCustomAmount] = useState("");
  const [selectedPreset, setSelectedPreset] = useState(500);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const presets = [
    { amount: 100, label: "1 Assessment", desc: "100 INR credits" },
    { amount: 500, label: "5 Assessments", desc: "500 INR credits", popular: true },
    { amount: 1000, label: "10 Assessments", desc: "1,000 INR credits" },
    { amount: 2000, label: "20 Assessments", desc: "2,000 INR credits" },
  ];

  // Fetch transaction history on load
  const fetchHistory = async () => {
    try {
      setHistoryLoading(true);
      const res = await axios.get(`${serverUrl}/api/wallet/history`, {
        withCredentials: true,
      });
      if (res.data?.transactions) {
        setTransactions(res.data.transactions);
      }
    } catch (err) {
      console.error("Failed to load transactions:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (userData) {
      fetchHistory();
    }
  }, [userData]);

  const effectiveAmount = customAmount ? Number(customAmount) : selectedPreset;
  const currentBalance = userData?.walletBalance ?? userData?.credits ?? 0;

  const handleTopup = async () => {
    if (!userData) {
      setErrorMsg("Please sign in to add money to your wallet.");
      return;
    }

    if (!effectiveAmount || effectiveAmount < 100) {
      setErrorMsg("Minimum top-up amount is ₹100.");
      return;
    }

    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      // 1. Create order on backend
      const orderRes = await axios.post(
        `${serverUrl}/api/wallet/create-order`,
        { amount: effectiveAmount },
        { withCredentials: true }
      );

      const orderData = orderRes.data?.order;
      const keyId = orderRes.data?.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;

      if (!orderData || !orderData.id) {
        throw new Error("Failed to initialize payment order.");
      }

      // 2. Open Razorpay Checkout modal
      const options = {
        key: keyId,
        amount: orderData.amount,
        currency: "INR",
        name: "InterviewIQ",
        description: `Wallet Top-Up: ₹${effectiveAmount}`,
        order_id: orderData.id,
        prefill: {
          name: userData.name,
          email: userData.email,
        },
        theme: {
          color: "#000000",
        },
        handler: async function (response) {
          try {
            setLoading(true);
            // 3. Verify signature on backend
            const verifyRes = await axios.post(
              `${serverUrl}/api/wallet/verify-payment`,
              {
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              },
              { withCredentials: true }
            );

            if (verifyRes.data?.success) {
              setSuccessMsg(`Payment successful! ₹${effectiveAmount} added to your wallet.`);
              // Update user state in Redux
              if (verifyRes.data.company) {
                dispatch(setUserData(verifyRes.data.company));
              } else {
                dispatch(
                  setUserData({
                    ...userData,
                    walletBalance: verifyRes.data.walletBalance,
                    credits: verifyRes.data.walletBalance,
                  })
                );
              }
              // Refresh history
              fetchHistory();
              setCustomAmount("");
            }
          } catch (verifyError) {
            console.error("Verification failed:", verifyError);
            setErrorMsg(
              verifyError.response?.data?.message ||
                "Payment verification failed. Please contact support if debited."
            );
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: function () {
            setLoading(false);
          },
        },
      };

      if (!window.Razorpay) {
        // Dynamically load Razorpay script if missing
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        script.onload = () => {
          const rzp = new window.Razorpay(options);
          rzp.open();
        };
        document.body.appendChild(script);
      } else {
        const rzp = new window.Razorpay(options);
        rzp.open();
      }
    } catch (error) {
      console.error("Top-up error:", error);
      setErrorMsg(
        error.response?.data?.message ||
          error.message ||
          "Failed to process top-up request."
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 py-8 w-full">
        {/* Navigation & Header */}
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-sm text-gray-500 hover:text-black mb-6 transition cursor-pointer"
        >
          <FaArrowLeft size={12} />
          <span>Back</span>
        </button>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm mb-8">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
              <FaWallet size={13} className="text-gray-700" />
              <span>Company Credit Wallet</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
              Manage Balance & Top-Up
            </h1>
            <p className="text-sm text-gray-600 mt-1 max-w-xl">
              Assessments require a minimum balance of ₹100. Each newly created assessment consumes exactly ₹100. Saving drafts or viewing history is completely free.
            </p>
          </div>

          {/* Current Balance Display */}
          <div className="bg-gray-50 border border-gray-200 rounded-2xl p-5 min-w-[220px] text-center md:text-right">
            <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">
              Current Available Balance
            </p>
            <p className="text-3xl font-extrabold text-gray-900 mt-1">
              ₹{currentBalance}
            </p>
            <p className="text-[11px] text-gray-400 mt-1">
              {currentBalance >= 100
                ? `Enough for ${Math.floor(currentBalance / 100)} assessment(s)`
                : "Insufficient to create new assessment"}
            </p>
          </div>
        </div>

        {/* Status Alerts */}
        {errorMsg && (
          <div className="mb-6 p-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl">
            {errorMsg}
          </div>
        )}
        {successMsg && (
          <div className="mb-6 p-4 text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl flex items-center gap-2">
            <FaCheckCircle size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Top-up Selection Section */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm mb-8">
          <h2 className="text-lg font-bold text-gray-900 mb-2">
            Select Top-Up Amount
          </h2>
          <p className="text-xs text-gray-500 mb-6">
            Choose a preset or enter a custom amount (minimum ₹100). Payments are secured and verified via Razorpay.
          </p>

          {/* Presets Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
            {presets.map((p) => {
              const isSelected = selectedPreset === p.amount && !customAmount;
              return (
                <div
                  key={p.amount}
                  onClick={() => {
                    setSelectedPreset(p.amount);
                    setCustomAmount("");
                  }}
                  className={`relative p-5 rounded-xl border text-center cursor-pointer transition ${
                    isSelected
                      ? "border-black bg-gray-50 ring-2 ring-black"
                      : "border-gray-200 hover:border-gray-400 bg-white"
                  }`}
                >
                  {p.popular && (
                    <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-black text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                      Popular
                    </span>
                  )}
                  <p className="text-xl font-bold text-gray-900">₹{p.amount}</p>
                  <p className="text-xs font-semibold text-gray-700 mt-1">
                    {p.label}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">{p.desc}</p>
                </div>
              );
            })}
          </div>

          {/* Custom Amount Field */}
          <div className="max-w-xs mb-6">
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              Or Enter Custom Amount (₹)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500 font-bold">
                ₹
              </span>
              <input
                type="number"
                min="100"
                step="50"
                placeholder="e.g. 1500"
                value={customAmount}
                onChange={(e) => {
                  setCustomAmount(e.target.value);
                  setSelectedPreset(null);
                }}
                className="w-full pl-8 pr-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-black"
              />
            </div>
          </div>

          {/* Checkout CTA */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t border-gray-100">
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <FaShieldAlt size={14} className="text-green-600" />
              <span>256-bit encrypted transaction with instant automated crediting</span>
            </div>

            <button
              onClick={handleTopup}
              disabled={loading || !effectiveAmount || effectiveAmount < 100}
              className="bg-black hover:bg-gray-800 disabled:opacity-50 text-white font-medium text-sm px-6 py-3 rounded-xl transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <FaPlus size={12} />
              <span>
                {loading
                  ? "Processing..."
                  : `Add ₹${effectiveAmount || 0} via Razorpay`}
              </span>
            </button>
          </div>
        </div>

        {/* Transaction History Ledger */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <FaHistory size={16} className="text-gray-700" />
              <h2 className="text-lg font-bold text-gray-900">
                Transaction History Ledger
              </h2>
            </div>
            <button
              onClick={fetchHistory}
              className="text-xs text-gray-500 hover:text-black transition"
            >
              Refresh
            </button>
          </div>

          {historyLoading ? (
            <p className="text-sm text-gray-400 py-8 text-center">
              Loading ledger transactions...
            </p>
          ) : transactions.length === 0 ? (
            <p className="text-sm text-gray-400 py-8 text-center">
              No transactions recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-400 uppercase tracking-wider font-semibold">
                    <th className="py-3 px-3">Date</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Description</th>
                    <th className="py-3 px-3">Order / Payment ID</th>
                    <th className="py-3 px-3 text-right">Amount</th>
                    <th className="py-3 px-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {transactions.map((tx) => (
                    <tr key={tx._id} className="hover:bg-gray-50 transition">
                      <td className="py-3 px-3 text-gray-600 whitespace-nowrap">
                        {new Date(tx.createdAt).toLocaleDateString()} {" "}
                        {new Date(tx.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`font-semibold uppercase tracking-wider text-[10px] px-2 py-0.5 rounded-full ${
                            tx.transactionType === "credit"
                              ? "bg-green-100 text-green-700"
                              : "bg-orange-100 text-orange-700"
                          }`}
                        >
                          {tx.transactionType}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-gray-800 font-medium">
                        {tx.description || "Wallet transaction"}
                      </td>
                      <td className="py-3 px-3 text-gray-500 font-mono text-[11px]">
                        {tx.razorpayPaymentId || tx.razorpayOrderId || "N/A"}
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-bold ${
                          tx.transactionType === "credit"
                            ? "text-green-600"
                            : "text-gray-900"
                        }`}
                      >
                        {tx.transactionType === "credit" ? "+" : "-"}₹
                        {tx.amount}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            tx.status === "paid"
                              ? "bg-gray-100 text-gray-700"
                              : tx.status === "created"
                              ? "bg-yellow-50 text-yellow-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {tx.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

export default Pricing;
