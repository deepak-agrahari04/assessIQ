




import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup } from "firebase/auth";


const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_APIKEY,
  authDomain: "interviewiq-79011.firebaseapp.com",
  projectId: "interviewiq-79011",
  storageBucket: "interviewiq-79011.firebasestorage.app",
  messagingSenderId: "863385287635",
  appId: "1:863385287635:web:838b14fb29671f211f8d26"
};


export function signInWithGoogle() {
  if (!firebaseConfig.apiKey?.trim()) {
    throw new Error("Google sign-in is unavailable. Please contact your portal administrator.");
  }
  const app = initializeApp(firebaseConfig);
  return signInWithPopup(getAuth(app), new GoogleAuthProvider());
}
