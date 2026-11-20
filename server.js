const db = require("./db");
const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();
const PORT = 3000;

// Allow JSON requests
app.use(express.json());

// Serve existing website files
app.use(express.static(__dirname));

// ==========================================
// JSON STORAGE HELPERS
// Used temporarily for Billing and Returns
// ==========================================

const ordersFile = path.join(__dirname, "billing-orders.json");
const returnsFile = path.join(__dirname, "return-requests.json");
const registrationsFile = path.join(__dirname, "registrations.json");

function readArray(file) {
  if (!fs.existsSync(file)) {
    return [];
  }

  const data = JSON.parse(fs.readFileSync(file, "utf8"));

  if (!Array.isArray(data)) {
    throw new Error("Invalid JSON storage");
  }

  return data;
}

function writeArray(file, items) {
  fs.writeFileSync(file, JSON.stringify(items, null, 2));
}

// ==========================================
// MYSQL SESSION CRUD
// ==========================================

// READ - Get all conference sessions
app.get("/api/sessions", async (req, res) => {
  try {
    const [rows] = await db.execute("SELECT * FROM sessions ORDER BY id");

    res.json(rows);
  } catch (error) {
    console.error("Session GET error:", error);

    res.status(500).json({
      message: "Unable to load sessions.",
    });
  }
});

// CREATE - Add a new session
app.post("/api/sessions", async (req, res) => {
  const { id, description, category, format, speaker, price } = req.body || {};

  if (
    !id ||
    !description ||
    !category ||
    price === undefined ||
    price === null ||
    price === "" ||
    !Number.isFinite(Number(price)) ||
    Number(price) < 0
  ) {
    return res.status(400).json({
      message: "Please provide valid session information.",
    });
  }

  try {
    await db.execute(
      `INSERT INTO sessions
       (id, description, category, format, speaker, price)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        id,
        description,
        category,
        format || null,
        speaker || null,
        Number(price),
      ],
    );

    res.status(201).json({
      message: "Session added successfully!",
      id: id,
    });
  } catch (error) {
    console.error("Session POST error:", error);

    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      message:
        error.code === "ER_DUP_ENTRY"
          ? "That session ID already exists."
          : "Unable to add session.",
    });
  }
});

// UPDATE - Edit an existing session
app.put("/api/sessions/:id", async (req, res) => {
  const { description, category, format, speaker, price } = req.body || {};

  if (
    !description ||
    !category ||
    price === undefined ||
    price === null ||
    price === "" ||
    !Number.isFinite(Number(price)) ||
    Number(price) < 0
  ) {
    return res.status(400).json({
      message: "Please provide valid session information.",
    });
  }

  try {
    const [result] = await db.execute(
      `UPDATE sessions
       SET description = ?,
           category = ?,
           format = ?,
           speaker = ?,
           price = ?
       WHERE id = ?`,
      [
        description,
        category,
        format || null,
        speaker || null,
        Number(price),
        req.params.id,
      ],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Session not found.",
      });
    }

    res.json({
      message: "Session updated successfully!",
    });
  } catch (error) {
    console.error("Session PUT error:", error);

    res.status(500).json({
      message: "Unable to update session.",
    });
  }
});

// DELETE - Remove a session
app.delete("/api/sessions/:id", async (req, res) => {
  try {
    const [result] = await db.execute("DELETE FROM sessions WHERE id = ?", [
      req.params.id,
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Session not found.",
      });
    }

    res.json({
      message: "Session deleted successfully!",
    });
  } catch (error) {
    console.error("Session DELETE error:", error);

    res.status(500).json({
      message: "Unable to delete session.",
    });
  }
});

// ==========================================
// MYSQL PROPOSAL CRUD
// ==========================================

// READ - Get proposals
app.get("/api/proposals", async (req, res) => {
  try {
    const status = req.query.status;

    let sql = `
      SELECT
        id,
        title,
        abstract,
        speaker,
        email,
        category,
        status,
        submitted_at AS submittedAt,
        reviewed_at AS reviewedAt
      FROM proposals
    `;

    const values = [];

    if (status) {
      sql += " WHERE status = ?";
      values.push(status);
    }

    sql += " ORDER BY submitted_at DESC";

    const [rows] = await db.execute(sql, values);

    res.json(rows);
  } catch (error) {
    console.error("Proposal GET error:", error);

    res.status(500).json({
      message: "Unable to load proposals.",
    });
  }
});

// CREATE - Submit a proposal
app.post("/api/proposals", async (req, res) => {
  const { title, abstract, speaker, email, category } = req.body || {};

  if (
    ![title, abstract, speaker, email, category].every(
      (value) => typeof value === "string" && value.trim(),
    ) ||
    title.trim().length < 5 ||
    abstract.trim().length < 30 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return res.status(400).json({
      message: "Please complete all proposal fields correctly.",
    });
  }

  const id = crypto.randomUUID();

  try {
    await db.execute(
      `INSERT INTO proposals
       (id, title, abstract, speaker, email, category, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        title.trim(),
        abstract.trim(),
        speaker.trim(),
        email.trim(),
        category.trim(),
        "pending",
      ],
    );

    res.status(201).json({
      message: "Proposal submitted for review!",
      proposal: {
        id,
        title,
        abstract,
        speaker,
        email,
        category,
        status: "pending",
      },
    });
  } catch (error) {
    console.error("Proposal POST error:", error);

    res.status(500).json({
      message: "Unable to submit proposal.",
    });
  }
});

// UPDATE - Approve or reject a proposal
app.patch("/api/proposals/:id", async (req, res) => {
  const { status } = req.body || {};

  if (!["approved", "rejected"].includes(status)) {
    return res.status(400).json({
      message: "Status must be approved or rejected.",
    });
  }

  try {
    const [result] = await db.execute(
      `UPDATE proposals
       SET status = ?, reviewed_at = NOW()
       WHERE id = ? AND status = 'pending'`,
      [status, req.params.id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Pending proposal not found.",
      });
    }

    res.json({
      message: `Proposal ${status}.`,
    });
  } catch (error) {
    console.error("Proposal PATCH error:", error);

    res.status(500).json({
      message: "Unable to update proposal.",
    });
  }
});

// DELETE - Remove a proposal
app.delete("/api/proposals/:id", async (req, res) => {
  try {
    const [result] = await db.execute("DELETE FROM proposals WHERE id = ?", [
      req.params.id,
    ]);

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Proposal not found.",
      });
    }

    res.json({
      message: "Proposal deleted successfully!",
    });
  } catch (error) {
    console.error("Proposal DELETE error:", error);

    res.status(500).json({
      message: "Unable to delete proposal.",
    });
  }
});

// ==========================================
// CONFERENCE REGISTRATION
// ==========================================

app.post("/api/registrations", async (req, res) => {
  const {
    fullName,
    email,
    participationType,
    selectedSessions,
    attendanceConfirmed,
    comments,
  } = req.body || {};

  // Validate required information.
  if (
    !fullName ||
    !email ||
    !participationType ||
    !Array.isArray(selectedSessions) ||
    selectedSessions.length === 0 ||
    attendanceConfirmed !== true
  ) {
    return res.status(400).json({
      message: "Please complete all required fields.",
    });
  }

  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();

    // Save attendee information.
    const [attendeeResult] = await connection.execute(
      `INSERT INTO attendees
       (full_name, email, participation_type,
        attendance_confirmed, comments)
       VALUES (?, ?, ?, ?, ?)`,
      [
        fullName.trim(),
        email.trim(),
        participationType,
        attendanceConfirmed,
        comments || null,
      ],
    );

    // Get the automatically generated attendee ID.
    const attendeeId = attendeeResult.insertId;

    // Save each selected session.
    for (const sessionId of selectedSessions) {
      const [sessionRows] = await connection.execute(
        "SELECT id FROM sessions WHERE id = ?",
        [sessionId],
      );

      if (sessionRows.length === 0) {
        const error = new Error("One of the selected sessions was not found.");
        error.statusCode = 400;
        throw error;
      }

      await connection.execute(
        `INSERT INTO registrations (attendee_id, session_id)
         VALUES (?, ?)`,
        [attendeeId, sessionId],
      );
    }

    // Save all database changes.
    await connection.commit();

    res.status(201).json({
      message: "Registration successfully submitted!",
      attendeeId: attendeeId,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Registration error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "This email address is already registered.",
      });
    }

    res.status(error.statusCode || 500).json({
      message: error.statusCode
        ? error.message
        : "Unable to save registration.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// ==========================================
// BILLING BACKEND
// Temporary JSON storage
// ==========================================

app.post("/api/billing", (req, res) => {
  const { fullName, email, address, paymentMethod, items } = req.body || {};

  if (
    typeof fullName !== "string" ||
    !fullName.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "") ||
    !address ||
    ![address.street, address.city, address.state, address.zip].every(
      (value) => typeof value === "string" && value.trim(),
    ) ||
    !paymentMethod ||
    paymentMethod.type !== "Demo card (not charged)" ||
    !/^\d{4}$/.test(paymentMethod.last4 || "") ||
    !Array.isArray(items) ||
    items.length === 0 ||
    !items.every(
      (item) =>
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.price === "number" &&
        Number.isFinite(item.price) &&
        item.price >= 0,
    )
  ) {
    return res.status(400).json({
      message: "Invalid billing or order information.",
    });
  }

  if (
    "cardNumber" in req.body ||
    "securityCode" in req.body ||
    "cvv" in req.body
  ) {
    return res.status(400).json({
      message: "Do not send full payment credentials.",
    });
  }

  try {
    const orders = readArray(ordersFile);

    const order = {
      id: crypto.randomUUID(),
      fullName: fullName.trim(),
      email: email.trim(),
      address,
      paymentMethod: {
        type: paymentMethod.type,
        last4: paymentMethod.last4,
      },
      items,
      total: Number(
        items.reduce((sum, item) => sum + item.price, 0).toFixed(2),
      ),
      shipping: "Digital registration - no shipping",
      status: "demo_order",
      createdAt: new Date().toISOString(),
    };

    orders.push(order);
    writeArray(ordersFile, orders);

    res.status(201).json({
      message: "Demo order saved. No payment was charged.",
      order,
    });
  } catch (error) {
    console.error("Billing error:", error);

    res.status(500).json({
      message: "Unable to save demo order.",
    });
  }
});

// ==========================================
// ORDERS BACKEND
// ==========================================

app.get("/api/orders", (req, res) => {
  try {
    const orders = readArray(ordersFile);

    const orderList = orders.map((order) => ({
      id: order.id,
      fullName: order.fullName,
      items: order.items,
      total: order.total,
    }));

    res.json(orderList);
  } catch (error) {
    console.error("Orders error:", error);

    res.status(500).json({
      message: "Unable to load orders.",
    });
  }
});

// ==========================================
// RETURNS BACKEND
// ==========================================

app.get("/api/returns", (req, res) => {
  try {
    res.json(readArray(returnsFile));
  } catch (error) {
    console.error("Returns GET error:", error);

    res.status(500).json({
      message: "Unable to load return requests.",
    });
  }
});

app.post("/api/returns", (req, res) => {
  const { orderId, itemId, reason, details } = req.body || {};

  if (
    !orderId ||
    !itemId ||
    typeof reason !== "string" ||
    !reason.trim() ||
    (details !== undefined &&
      (typeof details !== "string" || details.length > 500))
  ) {
    return res.status(400).json({
      message: "Provide an order, session, and cancellation reason.",
    });
  }

  try {
    const orders = readArray(ordersFile);

    const order = orders.find((order) => order.id === orderId);

    const item = order && order.items.find((item) => item.id === itemId);

    if (!item) {
      return res.status(404).json({
        message: "Order or session not found.",
      });
    }

    const requests = readArray(returnsFile);

    const duplicate = requests.some(
      (request) => request.orderId === orderId && request.itemId === itemId,
    );

    if (duplicate) {
      return res.status(409).json({
        message: "A return request already exists for this session.",
      });
    }

    const request = {
      id: crypto.randomUUID(),
      orderId,
      itemId,
      productName: item.name,
      price: item.price,
      reason: reason.trim(),
      details: details || "",
      status: "pending",
      createdAt: new Date().toISOString(),
    };

    requests.push(request);
    writeArray(returnsFile, requests);

    res.status(201).json({
      message: "Return request submitted.",
      request,
    });
  } catch (error) {
    console.error("Returns POST error:", error);

    res.status(500).json({
      message: "Unable to save return request.",
    });
  }
});

// ==========================================
// START SERVER AND VERIFY MYSQL
// ==========================================

async function startServer() {
  try {
    await db.query("SELECT 1");

    console.log("MySQL database connected successfully!");

    app.listen(PORT, () => {
      console.log(`Conference server running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error("MySQL connection failed:", error.message);
    process.exitCode = 1;
    await db.end();
  }
}

startServer();
