




import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";


const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_APIKEY,
  authDomain: "interviewiq-79011.firebaseapp.com",
  projectId: "interviewiq-79011",
  storageBucket: "interviewiq-79011.firebasestorage.app",
  messagingSenderId: "863385287635",
  appId: "1:863385287635:web:838b14fb29671f211f8d26"
};


const app = initializeApp(firebaseConfig);

const auth = getAuth(app);


const provider = new GoogleAuthProvider();

export {auth, provider };