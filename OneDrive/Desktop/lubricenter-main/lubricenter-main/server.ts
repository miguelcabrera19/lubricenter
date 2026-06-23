import express from "express";
import { createServer as createViteServer } from "vite";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { MercadoPagoConfig, Preference } from 'mercadopago';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === 'production';
const PORT = parseInt(process.env.PORT || '3000', 10);
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN || 'TEST-748337118059184-061714-78012f824f2e29f7927fc9dee43c626e-2520047460';

async function startServer() {
  const app = express();
  const DATA_PATH = path.join(__dirname, "data", "appointments.json");

  app.use(express.json());

  const client = new MercadoPagoConfig({ 
    accessToken: MP_ACCESS_TOKEN
  });

  app.post("/api/create_preference", async (req, res) => {
    try {
      const preference = new Preference(client);

      let rawPrice = req.body.price ? String(req.body.price) : "1500";
      let cleanPrice = rawPrice.replace(/\$/g, "").replace(/\./g, "").replace(/,/g, ".").trim();
      
      const parsedPrice = Math.round(Number(cleanPrice));

      const result = await preference.create({
        body: {
          items: [
            {
              id: "sena-lubricenter",
              title: req.body.title || "Sena de Servicio - Lubricenter", 
              quantity: 1,
              unit_price: parsedPrice,
              currency_id: "ARS" 
            }
          ],
          back_urls: {
            success: `${BASE_URL}/`,
            failure: `${BASE_URL}/`,
            pending: `${BASE_URL}/`
          },
          auto_return: "approved",
        }
      });

      res.json({ 
        id: result.id,
        init_point: result.init_point 
      });
    } catch (error) {
      console.error("Error crítico al generar la preferencia en Mercado Pago:", error);
      res.status(500).json({ error: "No se pudo crear la preferencia de pago" });
    }
  });

  app.get("/api/appointments", (req, res) => {
    try {
      if (!fs.existsSync(DATA_PATH)) {
        return res.json([]);
      }
      const data = fs.readFileSync(DATA_PATH, "utf-8");
      res.json(JSON.parse(data));
    } catch (error) {
      res.status(500).json({ error: "No se pudieron cargar las citas" });
    }
  });

  app.post("/api/appointments", (req, res) => {
    try {
      const newAppointment = req.body;
      let appointments = [];
      
      if (fs.existsSync(DATA_PATH)) {
        const data = fs.readFileSync(DATA_PATH, "utf-8");
        appointments = JSON.parse(data);
      } else {
        const dir = path.dirname(DATA_PATH);
        if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
        }
      }

      appointments.push({
        id: Date.now().toString(),
        ...newAppointment,
        status: newAppointment.status || "Pendiente",
        color: newAppointment.color || "amber-400"
      });

      fs.writeFileSync(DATA_PATH, JSON.stringify(appointments, null, 2));
      res.status(201).json(appointments[appointments.length - 1]);
    } catch (error) {
      res.status(500).json({ error: "No se pudo guardar la cita" });
    }
  });

  app.delete("/api/appointments/:id", (req, res) => {
    try {
      const { id } = req.params;
      if (!fs.existsSync(DATA_PATH)) {
        return res.status(404).json({ error: "No hay citas registradas" });
      }

      const data = fs.readFileSync(DATA_PATH, "utf-8");
      let appointments = JSON.parse(data);
      
      const initialLength = appointments.length;
      appointments = appointments.filter((apt: any) => apt.id !== id);

      if (appointments.length === initialLength) {
        return res.status(404).json({ error: "Cita no encontrada" });
      }

      fs.writeFileSync(DATA_PATH, JSON.stringify(appointments, null, 2));
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "No se pudo eliminar la cita" });
    }
  });

  app.patch("/api/appointments/:id", (req, res) => {
    try {
      const { id } = req.params;
      const updates = req.body;
      
      if (!fs.existsSync(DATA_PATH)) {
        return res.status(404).json({ error: "No hay citas registradas" });
      }

      const data = fs.readFileSync(DATA_PATH, "utf-8");
      let appointments = JSON.parse(data);
      
      const index = appointments.findIndex((apt: any) => apt.id === id);
      if (index === -1) {
        return res.status(404).json({ error: "Cita no encontrada" });
      }

      appointments[index] = { ...appointments[index], ...updates };

      fs.writeFileSync(DATA_PATH, JSON.stringify(appointments, null, 2));
      res.json(appointments[index]);
    } catch (error) {
      res.status(500).json({ error: "No se pudo actualizar la cita" });
    }
  });

  if (isProd) {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor corriendo en ${BASE_URL}`);
  });
}

startServer();
