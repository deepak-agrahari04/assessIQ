import React from "react";
import { FaBuilding } from "react-icons/fa";

function Footer() {
  return (
    <footer className="bg-white border-t border-gray-200 mt-auto py-6">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-gray-500">
        <div className="flex items-center gap-2">
          <div className="bg-black text-white p-1 rounded-md">
            <FaBuilding size={12} />
          </div>
          <span className="font-semibold text-gray-700">InterviewIQ</span>
          <span>© 2026 InterviewIQ. All rights reserved.</span>
        </div>

        <div className="flex items-center gap-6">
          <a href="#privacy" className="hover:text-gray-900 transition">
            Privacy Policy
          </a>
          <a href="#terms" className="hover:text-gray-900 transition">
            Terms of Service
          </a>
          <a href="#security" className="hover:text-gray-900 transition">
            Security
          </a>
          <a href="#support" className="hover:text-gray-900 transition">
            Support
          </a>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
