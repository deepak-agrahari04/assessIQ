import mongoose from "mongoose";

import dns from "node:dns";

// Force Node to use these DNS servers
dns.setServers(["1.1.1.1", "8.8.8.8"]);

const connectDb = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URL)
    console.log("MongoDB connected successfully");
  } catch (error) {
    console.error("Error connecting to MongoDB:", error);
    
  } 
}

export default connectDb;