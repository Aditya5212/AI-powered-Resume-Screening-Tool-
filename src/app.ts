import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import dotenv from "dotenv";
import uploadRoutes from "./routes/uploadRoutes.js";

dotenv.config();

const app = express();

app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Simple health check route
app.get("/", (req, res) => {
  res.send("JobTalk Backend is running");
});

// File upload routes
app.use("/api/upload", uploadRoutes);

export default app;
