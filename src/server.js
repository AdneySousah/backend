import express from "express";
import dotenv from "dotenv";
import auth from "./routes/auth.js";
import services from "./routes/services.js";
import availability from "./routes/availability.js";
import slots from "./routes/slots.js";
import appointments from "./routes/appointments.js";
import payments from "./routes/payments.js";
import nps from "./routes/nps.js";
import cors from "cors";

dotenv.config();

const app = express();
app.use(cors({ origin: ["http://localhost:5173", "http://localhost:3000"] }));
app.use(express.json());


app.get("/", (_,res)=>res.json({ok:true, name:"odontoclin-api"}));

app.use("/auth", auth);
app.use("/services", services);
app.use("/availability-rules", availability);
app.use("/slots", slots);
app.use("/appointments", appointments);
app.use("/payments", payments);
app.use("/nps", nps);

const port = process.env.PORT || 4000;
app.listen(port, ()=>console.log(`API on :${port}`));
