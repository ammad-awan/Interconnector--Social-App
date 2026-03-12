const Message = require('../models/Message');
const User = require('../models/User');
const ObjectID = require("mongodb").ObjectID;
const aiChatsCollection = require("../db").db().collection("aiChats");

exports.viewMessageScreen = async (req, res) => {
  try {
      if (!aiChatsCollection) {
          console.error("Database collection is not initialized.");
          return res.status(500).json({ error: "Database connection issue." });
      }

      const userId = req.params.userId;
      const aiChats = await aiChatsCollection.find({ userId }).sort({ timestamp: -1 }).toArray();

      res.render('messages-screen', {
          aiChats,
          user: req.session.user,
          errors: req.flash("errors"),
          success: req.flash("success")
      });
  } catch (error) {
      console.error('Error loading AI chat history:', error);
      res.status(500).json({ error: "Failed to load AI chat history" });
  }
};

exports.viewMessages = async function (req, res) {
  if (typeof req.params.id !== "string" || !ObjectID.isValid(req.params.id)) {
    return res.render('404', { title: '404 Page' });
  }

  try {
    const targetUser = await User.findById(req.params.id); // Assuming User.findById works.
    const messages = await Message.getMessagesBetweenUsers(req.session.user._id, req.params.id);

    res.render('chat', {
      title: `Chat with ${targetUser.username}`,
      targetUser,
      messages,
      session: req.session, // Pass the session explicitly to EJS
    });
  } catch (error) {
    console.error("Error in viewMessages:", error);
    res.render('404', { title: '404 Page' });
  }
};


exports.getMessages = async (req, res) => {
  try {
    const messages = await Message.getMessagesBetweenUsers(req.session.user._id, req.params.receiverId);
    res.json({ success: true, messages });
  } catch (err) {
    console.error("Error in getMessages:", err);
    res.json({ success: false, error: "Failed to fetch messages" });
  }
};

exports.sendMessage = async (req, res) => {
  const { receiverId, text } = req.body;

  try {
    const message = new Message({
      sender: req.session.user._id,
      receiver: receiverId,
      text,
    });

    const savedMessage = await message.create();
    res.json({ success: true, message: savedMessage });
  } catch (err) {
    console.error("Error sending message:", err);
    res.json({ success: false, error: "Failed to send message" });
  }
};
