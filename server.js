
const db = require("./db");
const express = require("express");
const crypto = require("crypto");

const app = express();
const PORT = 3000;

// Allow JSON requests
app.use(express.json());

// Serve existing website files
app.use(express.static(__dirname));

// ==========================================
// MYSQL SESSION CRUD
// ==========================================

// READ - Get all conference sessions
app.get("/api/sessions", async (req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT * FROM sessions ORDER BY id"
    );

    console.log("MySQL sessions loaded:", rows.length);

    res.json(rows);
  } catch (error) {
    console.error("Session GET error:", error);

    res.status(500).json({
      message: "Unable to load sessions."
    });
  }
});

// CREATE - Add a new session
app.post("/api/sessions", async (req, res) => {
  const {
    id,
    description,
    category,
    format,
    speaker,
    price
  } = req.body || {};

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
      message: "Please provide valid session information."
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
        Number(price)
      ]
    );

    console.log("MySQL session created:", id);

    res.status(201).json({
      message: "Session added successfully!",
      id: id
    });
  } catch (error) {
    console.error("Session POST error:", error);

    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      message:
        error.code === "ER_DUP_ENTRY"
          ? "That session ID already exists."
          : "Unable to add session."
    });
  }
});

// UPDATE - Edit an existing session
app.put("/api/sessions/:id", async (req, res) => {
  const {
    description,
    category,
    format,
    speaker,
    price
  } = req.body || {};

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
      message: "Please provide valid session information."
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
        req.params.id
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Session not found."
      });
    }

    console.log("MySQL session updated:", req.params.id);

    res.json({
      message: "Session updated successfully!"
    });
  } catch (error) {
    console.error("Session PUT error:", error);

    res.status(500).json({
      message: "Unable to update session."
    });
  }
});

// DELETE - Remove a session
app.delete("/api/sessions/:id", async (req, res) => {
  try {
    const [result] = await db.execute(
      "DELETE FROM sessions WHERE id = ?",
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Session not found."
      });
    }

    console.log("MySQL session deleted:", req.params.id);

    res.json({
      message: "Session deleted successfully!"
    });
  } catch (error) {
    console.error("Session DELETE error:", error);

    res.status(500).json({
      message: "Unable to delete session."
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

    console.log("MySQL proposals loaded:", rows.length);

    res.json(rows);
  } catch (error) {
    console.error("Proposal GET error:", error);

    res.status(500).json({
      message: "Unable to load proposals."
    });
  }
});

// CREATE - Submit a proposal
app.post("/api/proposals", async (req, res) => {
  const {
    title,
    abstract,
    speaker,
    email,
    category
  } = req.body || {};

  if (
    ![title, abstract, speaker, email, category].every(
      (value) => typeof value === "string" && value.trim()
    ) ||
    title.trim().length < 5 ||
    abstract.trim().length < 30 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return res.status(400).json({
      message: "Please complete all proposal fields correctly."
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
        "pending"
      ]
    );

    console.log("MySQL proposal created:", id);

    res.status(201).json({
      message: "Proposal submitted for review!",
      proposal: {
        id,
        title,
        abstract,
        speaker,
        email,
        category,
        status: "pending"
      }
    });
  } catch (error) {
    console.error("Proposal POST error:", error);

    res.status(500).json({
      message: "Unable to submit proposal."
    });
  }
});

// UPDATE - Approve or reject a proposal
app.patch("/api/proposals/:id", async (req, res) => {
  const { status } = req.body || {};

  if (!["approved", "rejected"].includes(status)) {
    return res.status(400).json({
      message: "Status must be approved or rejected."
    });
  }

  try {
    const [result] = await db.execute(
      `UPDATE proposals
       SET status = ?, reviewed_at = NOW()
       WHERE id = ? AND status = 'pending'`,
      [status, req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Pending proposal not found."
      });
    }

    console.log(
      "MySQL proposal updated:",
      req.params.id,
      status
    );

    res.json({
      message: `Proposal ${status}.`
    });
  } catch (error) {
    console.error("Proposal PATCH error:", error);

    res.status(500).json({
      message: "Unable to update proposal."
    });
  }
});

// DELETE - Remove a proposal
app.delete("/api/proposals/:id", async (req, res) => {
  try {
    const [result] = await db.execute(
      "DELETE FROM proposals WHERE id = ?",
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Proposal not found."
      });
    }

    console.log("MySQL proposal deleted:", req.params.id);

    res.json({
      message: "Proposal deleted successfully!"
    });
  } catch (error) {
    console.error("Proposal DELETE error:", error);

    res.status(500).json({
      message: "Unable to delete proposal."
    });
  }
});

// ==========================================
// MYSQL ATTENDEE CRUD
// ==========================================

// READ - Get all attendees
app.get("/api/attendees", async (req, res) => {
  try {
    const [rows] = await db.execute(
      "SELECT * FROM attendees ORDER BY attendee_id DESC"
    );

    console.log("MySQL attendees loaded:", rows.length);

    res.json(rows);
  } catch (error) {
    console.error("Attendee GET error:", error);

    res.status(500).json({
      message: "Unable to load attendees."
    });
  }
});

// CREATE - Add a new attendee
app.post("/api/attendees", async (req, res) => {
  const {
    fullName,
    email,
    participationType,
    attendanceConfirmed,
    comments
  } = req.body || {};

  if (
    typeof fullName !== "string" ||
    !fullName.trim() ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !["In-person", "Virtual", "VIP"].includes(participationType) ||
    attendanceConfirmed !== true
  ) {
    return res.status(400).json({
      message: "Please complete all required attendee fields."
    });
  }

  try {
    const [result] = await db.execute(
      `INSERT INTO attendees
       (full_name, email, participation_type,
        attendance_confirmed, comments)
       VALUES (?, ?, ?, ?, ?)`,
      [
        fullName.trim(),
        email.trim(),
        participationType,
        attendanceConfirmed,
        comments || null
      ]
    );

    console.log(
      "MySQL attendee created:",
      result.insertId
    );

    res.status(201).json({
      message: "Attendee registered successfully!",
      attendeeId: result.insertId
    });
  } catch (error) {
    console.error("Attendee POST error:", error);

    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      message:
        error.code === "ER_DUP_ENTRY"
          ? "This email address is already registered."
          : "Unable to register attendee."
    });
  }
});

// UPDATE - Edit an attendee
app.put("/api/attendees/:id", async (req, res) => {
  const {
    fullName,
    email,
    participationType,
    attendanceConfirmed,
    comments
  } = req.body || {};

  if (
    typeof fullName !== "string" ||
    !fullName.trim() ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !["In-person", "Virtual", "VIP"].includes(participationType) ||
    typeof attendanceConfirmed !== "boolean"
  ) {
    return res.status(400).json({
      message: "Please provide valid attendee information."
    });
  }

  try {
    const [result] = await db.execute(
      `UPDATE attendees
       SET full_name = ?,
           email = ?,
           participation_type = ?,
           attendance_confirmed = ?,
           comments = ?
       WHERE attendee_id = ?`,
      [
        fullName.trim(),
        email.trim(),
        participationType,
        attendanceConfirmed,
        comments || null,
        req.params.id
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Attendee not found."
      });
    }

    console.log("MySQL attendee updated:", req.params.id);

    res.json({
      message: "Attendee updated successfully!"
    });
  } catch (error) {
    console.error("Attendee PUT error:", error);

    res.status(error.code === "ER_DUP_ENTRY" ? 409 : 500).json({
      message:
        error.code === "ER_DUP_ENTRY"
          ? "That email address is already used by another attendee."
          : "Unable to update attendee."
    });
  }
});

// DELETE - Remove an attendee
app.delete("/api/attendees/:id", async (req, res) => {
  try {
    const [result] = await db.execute(
      "DELETE FROM attendees WHERE attendee_id = ?",
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        message: "Attendee not found."
      });
    }

    console.log("MySQL attendee deleted:", req.params.id);

    res.json({
      message: "Attendee deleted successfully!"
    });
  } catch (error) {
    console.error("Attendee DELETE error:", error);

    res.status(500).json({
      message:
        error.code === "ER_ROW_IS_REFERENCED_2"
          ? "Cannot delete this attendee because registration records are linked to it."
          : "Unable to delete attendee."
    });
  }
});

// ==========================================
// MYSQL CONFERENCE REGISTRATION
// ==========================================

app.post("/api/registrations", async (req, res) => {
  const {
    fullName,
    email,
    participationType,
    selectedSessions,
    attendanceConfirmed,
    comments
  } = req.body || {};

  if (
    !fullName ||
    !email ||
    !participationType ||
    !Array.isArray(selectedSessions) ||
    selectedSessions.length === 0 ||
    attendanceConfirmed !== true
  ) {
    return res.status(400).json({
      message: "Please complete all required fields."
    });
  }

  let connection;

  try {
    connection = await db.getConnection();

    await connection.beginTransaction();

    // Save attendee information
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
        comments || null
      ]
    );

    const attendeeId = attendeeResult.insertId;

    // Save each selected session
    for (const sessionId of selectedSessions) {
      const [sessionRows] = await connection.execute(
        "SELECT id FROM sessions WHERE id = ?",
        [sessionId]
      );

      if (sessionRows.length === 0) {
        const error = new Error(
          "One of the selected sessions was not found."
        );

        error.statusCode = 400;
        throw error;
      }

      await connection.execute(
        `INSERT INTO registrations
         (attendee_id, session_id)
         VALUES (?, ?)`,
        [attendeeId, sessionId]
      );
    }

    await connection.commit();

    console.log(
      "MySQL registration created:",
      attendeeId
    );

    res.status(201).json({
      message: "Registration successfully submitted!",
      attendeeId: attendeeId
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Registration error:", error);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "This email address is already registered."
      });
    }

    res.status(error.statusCode || 500).json({
      message: error.statusCode
        ? error.message
        : "Unable to save registration."
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// ==========================================
// MYSQL SHOPPING CART
// ==========================================

// READ - Get cart items for an attendee
app.get("/api/cart", async (req, res) => {
  const email = req.query.email;

  if (!email) {
    return res.status(400).json({
      message: "Attendee email is required."
    });
  }

  try {
    const [attendees] = await db.execute(
      "SELECT attendee_id FROM attendees WHERE email = ?",
      [email]
    );

    if (attendees.length === 0) {
      return res.status(404).json({
        message: "No registered attendee found with this email."
      });
    }

    const attendeeId = attendees[0].attendee_id;

    const [rows] = await db.execute(
      `SELECT
         cart_items.session_id AS id,
         sessions.description,
         sessions.category,
         sessions.format,
         sessions.speaker,
         sessions.price,
         cart_items.quantity
       FROM cart_items
       INNER JOIN sessions
         ON cart_items.session_id = sessions.id
       WHERE cart_items.attendee_id = ?`,
      [attendeeId]
    );

    console.log("MySQL cart loaded:", attendeeId);

    res.json(rows);
  } catch (error) {
    console.error("Cart GET error:", error);

    res.status(500).json({
      message: "Unable to load cart."
    });
  }
});

// SAVE - Store cart items for an attendee
app.post("/api/cart", async (req, res) => {
  const { email, items } = req.body || {};

  if (
    typeof email !== "string" ||
    !email.trim() ||
    !Array.isArray(items) ||
    !items.every(
      (item) =>
        item &&
        typeof item.id === "string" &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0
    )
  ) {
    return res.status(400).json({
      message: "Invalid cart information or missing attendee email."
    });
  }

  let connection;

  try {
    connection = await db.getConnection();

    await connection.beginTransaction();

    const [attendees] = await connection.execute(
      "SELECT attendee_id FROM attendees WHERE email = ?",
      [email.trim()]
    );

    if (attendees.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        message: "No registered attendee found with this email."
      });
    }

    const attendeeId = attendees[0].attendee_id;

    // Remove the attendee's previous cart contents
    await connection.execute(
      "DELETE FROM cart_items WHERE attendee_id = ?",
      [attendeeId]
    );

    // Save each selected session
    for (const item of items) {
      const [sessions] = await connection.execute(
        "SELECT id FROM sessions WHERE id = ?",
        [item.id]
      );

      if (sessions.length === 0) {
        const error = new Error(
          "Session not found: " + item.id
        );

        error.statusCode = 400;
        throw error;
      }

      const cartId = `attendee-${attendeeId}`;

      await connection.execute(
        `INSERT INTO cart_items
         (cart_id, attendee_id, session_id, quantity)
         VALUES (?, ?, ?, ?)`,
        [
          cartId,
          attendeeId,
          item.id,
          item.quantity
        ]
      );
    }

    await connection.commit();

    console.log("MySQL cart saved:", attendeeId);

    res.json({
      message: "Cart saved successfully!"
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Cart POST error:", error);

    res.status(error.statusCode || 500).json({
      message: error.statusCode
        ? error.message
        : "Unable to save cart."
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// ==========================================
// JSON COLUMN HELPER
// ==========================================

function parseOrderItems(items) {
  return typeof items === "string"
    ? JSON.parse(items)
    : items;
}

// ==========================================
// MYSQL BILLING BACKEND
// ==========================================

// CREATE - Save a billing order
app.post("/api/billing", async (req, res) => {
  const {
    fullName,
    email,
    address,
    paymentMethod,
    items
  } = req.body || {};

  if (
    typeof fullName !== "string" ||
    !fullName.trim() ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || "") ||
    !address ||
    ![
      address.street,
      address.city,
      address.state,
      address.zip
    ].every(
      (value) =>
        typeof value === "string" && value.trim()
    ) ||
    !paymentMethod ||
    paymentMethod.type !== "Demo card (not charged)" ||
    !/^\d{4}$/.test(paymentMethod.last4 || "") ||
    !Array.isArray(items) ||
    items.length === 0 ||
    !items.every(
      (item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.price === "number" &&
        Number.isFinite(item.price) &&
        item.price >= 0
    )
  ) {
    return res.status(400).json({
      message: "Invalid billing or order information."
    });
  }

  // Do not accept full payment credentials
  if (
    "cardNumber" in req.body ||
    "securityCode" in req.body ||
    "cvv" in req.body
  ) {
    return res.status(400).json({
      message: "Do not send full payment credentials."
    });
  }

  try {
    const order = {
      id: crypto.randomUUID(),
      fullName: fullName.trim(),
      email: email.trim(),

      address: {
        street: address.street,
        city: address.city,
        state: address.state,
        zip: address.zip
      },

      paymentMethod: {
        type: paymentMethod.type,
        last4: paymentMethod.last4
      },

      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price
      })),

      total: Number(
        items.reduce(
          (sum, item) => sum + item.price,
          0
        ).toFixed(2)
      ),

      shipping: "Digital registration - no shipping",
      status: "demo_order",
      createdAt: new Date().toISOString()
    };

    await db.execute(
      `INSERT INTO billing_orders
       (
         id,
         full_name,
         email,
         address,
         payment_type,
         payment_last4,
         items,
         total,
         shipping,
         status
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        order.id,
        order.fullName,
        order.email,
        JSON.stringify(order.address),
        order.paymentMethod.type,
        order.paymentMethod.last4,
        JSON.stringify(order.items),
        order.total,
        order.shipping,
        order.status
      ]
    );

    console.log("MySQL order created:", order.id);

    res.status(201).json({
      message: "Demo order saved. No payment was charged.",
      order
    });
  } catch (error) {
    console.error("Billing error:", error);

    res.status(500).json({
      message: "Unable to save demo order."
    });
  }
});

// ==========================================
// MYSQL ORDERS BACKEND
// ==========================================

// READ - Get saved billing orders
app.get("/api/orders", async (req, res) => {
  try {
    const [orders] = await db.execute(
      `SELECT id, full_name, items, total
       FROM billing_orders
       ORDER BY created_at DESC`
    );

    const orderList = orders.map((order) => ({
      id: order.id,
      fullName: order.full_name,
      items: parseOrderItems(order.items),
      total: Number(order.total)
    }));

    console.log(
      "MySQL orders loaded:",
      orderList.length
    );

    res.json(orderList);
  } catch (error) {
    console.error("Orders error:", error);

    res.status(500).json({
      message: "Unable to load orders."
    });
  }
});

// ==========================================
// MYSQL RETURNS BACKEND
// ==========================================

// READ - Get all return requests
app.get("/api/returns", async (req, res) => {
  try {
    const [rows] = await db.execute(
      `SELECT
         id,
         order_id AS orderId,
         item_id AS itemId,
         product_name AS productName,
         price,
         reason,
         details,
         status,
         created_at AS createdAt
       FROM return_requests
       ORDER BY created_at DESC`
    );

    console.log("MySQL returns loaded:", rows.length);

    res.json(
      rows.map((row) => ({
        ...row,
        price: Number(row.price)
      }))
    );
  } catch (error) {
    console.error("Returns GET error:", error);

    res.status(500).json({
      message: "Unable to load return requests."
    });
  }
});

// CREATE - Submit a return request
app.post("/api/returns", async (req, res) => {
  const {
    orderId,
    itemId,
    reason,
    details
  } = req.body || {};

  if (
    !orderId ||
    !itemId ||
    typeof reason !== "string" ||
    !reason.trim() ||
    (
      details !== undefined &&
      (
        typeof details !== "string" ||
        details.length > 500
      )
    )
  ) {
    return res.status(400).json({
      message: "Provide an order, session, and cancellation reason."
    });
  }

  try {
    // Find the original order
    const [orders] = await db.execute(
      "SELECT items FROM billing_orders WHERE id = ?",
      [orderId]
    );

    if (orders.length === 0) {
      return res.status(404).json({
        message: "Order not found."
      });
    }

    const orderItems = parseOrderItems(
      orders[0].items
    );

    // Find the selected session
    const item = orderItems.find(
      (item) => item.id === itemId
    );

    if (!item) {
      return res.status(404).json({
        message: "Session not found in this order."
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
      createdAt: new Date().toISOString()
    };

    await db.execute(
      `INSERT INTO return_requests
       (
         id,
         order_id,
         item_id,
         product_name,
         price,
         reason,
         details,
         status
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        request.id,
        request.orderId,
        request.itemId,
        request.productName,
        request.price,
        request.reason,
        request.details,
        request.status
      ]
    );

    console.log("MySQL return created:", request.id);

    res.status(201).json({
      message: "Return request submitted.",
      request
    });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "A return request already exists for this session."
      });
    }

    console.error("Returns POST error:", error);

    res.status(500).json({
      message: "Unable to save return request."
    });
  }
});

// ==========================================
// START SERVER AND VERIFY MYSQL
// ==========================================

async function startServer() {
  try {
    await db.query("SELECT 1");

    console.log(
      "MySQL database connected successfully!"
    );

    app.listen(PORT, () => {
      console.log(
        `Conference server running at http://localhost:${PORT}`
      );
    });
  } catch (error) {
    console.error(
      "MySQL connection failed:",
      error.message
    );

    process.exitCode = 1;

    await db.end();
  }
}

startServer();
