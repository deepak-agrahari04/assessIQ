import express from "express";
import { googleAuth, getMe, logout } from "../controllers/auth.controller.js";
import isCompanyAuth from "../middlewares/isCompanyAuth.js";

const authRouter = express.Router();

authRouter.post("/google", googleAuth);
authRouter.get("/me", isCompanyAuth, getMe);
authRouter.get("/logout", logout);

export default authRouter;
