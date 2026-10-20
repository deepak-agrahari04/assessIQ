import React, { useEffect } from "react";
import { useSelector } from "react-redux";
import { FaTimes } from "react-icons/fa";
import Auth from "../pages/Auth";

function AuthModel({ onClose, onSuccess }) {
  const { userData } = useSelector((state) => state.user);

  useEffect(() => {
    if (userData && !onSuccess) {
      onClose();
    }
  }, [userData, onClose, onSuccess]);

  return (
    <div className="fixed inset-0 z-[9999] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative w-full max-w-md">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-10 text-gray-500 hover:text-gray-800 p-2 rounded-full hover:bg-gray-100 transition cursor-pointer"
          aria-label="Close modal"
        >
          <FaTimes size={16} />
        </button>

        <Auth isModel={true} onSuccess={onSuccess || onClose} />
      </div>
    </div>
  );
}

export default AuthModel;
