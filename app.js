require('dotenv').config();
const express = require("express");
const session = require("express-session");
const MongoStore = require("connect-mongo");
const flash = require("connect-flash");
const markdown = require("marked");
const sanitizeHTML = require("sanitize-html");
const multer = require("multer");
const path = require("path");
const app = express();
const sharedSession = require('express-socket.io-session')

require('dotenv').config(); // Add this at top of app.js
const { ObjectId } = require('mongodb').ObjectID;
const axios = require('axios');
const rateLimit = require('express-rate-limit');
const messagesCollection = require("./db").db().collection("messages");
const commentsCollection = require("./db").db().collection("comments");
const aiChatsCollection = require("./db").db().collection("aiChats");
const storiesCollection = require("./db").db().collection("stories");
const highlightsCollection = require("./db").db().collection("highlights");

// const rateLimiter = require('socket.io-rate-limiter');

// Session configuration
let sessionOptions = session({
  secret: "Why theee Maskkkkk,,,",
  store: new MongoStore({ client: require("./db") }),
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 1000 * 60 * 60 * 24, httpOnly: true }
});

app.use(sessionOptions);
app.use(flash());

// Middleware for EJS template access and user session handling
app.use(function (req, res, next) {
  // make our markdown function avalible from within ejs templates
  res.locals.filterUserHTML = function (content) {
    return sanitizeHTML(markdown.parse(content), { allowedTags: ["p", "br", "ul", "ol", "li", "strong", "bold", "i", "em", "h1", "h2", "h3", "h4", "h5", "h6"], allowedAttributes: {} })
  }

  // make all errors and success messages avalible on all templates
  res.locals.errors = req.flash("errors")
  res.locals.success = req.flash("success")

  // make current user Id avalible on the req object
  if (req.session.user) { req.visitorId = req.session.user._id } else { req.visitorId = 0 }

  // make user session data avalible from within view templates
  res.locals.user = req.session.user
  next()
})

// File upload handling using multer
const fileStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, 'public/uploads'));
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname);
  }
});
const upload = multer({ storage: fileStorage });
app.use((req, res, next) => {
  req.upload = upload.single('media'); // Making upload configuration available as req.upload
  next();
});

// Routers and middleware
const router = require("./router");
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static("public"));
app.set("views", "views");
app.set("view engine", "ejs");

// Use main router
app.use("/", router);

// Server-side (app.js or related server file)
const http = require('http');
const socketIo = require('socket.io');

const server = http.createServer(app);
const io = socketIo(server); // Ensure your server is passed here



// io.use(rateLimiter({
//   windowMs: 60 * 1000, // 1 minute
//   max: 10, // Max 10 messages per minute
//   onLimitReached: (socket) => {
//     socket.emit('error', 'Too many messages. Please wait a moment.');
//   }
// }));

io.on('connection', (socket) => {
  console.log('New client connected');

  socket.on('loadMessages', async ({ senderId, receiverId }) => {
    try {
      const messages = await messagesCollection
        .find({
          $or: [
            { sender: senderId, receiver: receiverId, deletedForSender: { $ne: true } },
            { sender: receiverId, receiver: senderId, deletedForReceiver: { $ne: true } },
          ],
        })
        .sort({ time: 1 })
        .toArray();

      socket.emit('previousMessages', messages);
    } catch (error) {
      console.error('Error loading messages:', error);
    }
  });


  // Handle sendMessage event
  socket.on('sendMessage', async ({ senderId, receiverId, text }) => {
    if (!senderId || !receiverId || !text) {
      return socket.emit('error', 'Missing required fields');
    }

    try {
      const message = {
        sender: senderId,
        receiver: receiverId,
        text,
        time: new Date(),
      };

      const savedMessage = await messagesCollection.insertOne(message);
      io.emit('receiveMessage', {
        sender: senderId,
        text,
        time: message.time,
        _id: savedMessage.insertedId,
      });
    } catch (error) {
      console.error('Error sending message:', error);
      socket.emit('error', 'Failed to send message');
    }
  });

  socket.on('deleteMessage', async ({ messageId, userId, deleteType }) => {

    if (!['deleteForMe', 'deleteForEveryone'].includes(deleteType)) {
      return socket.emit('error', 'Invalid delete type');
    }


    try {
      const message = await messagesCollection.findOne({ _id: ObjectId(messageId) });
      if (!message) {
        return socket.emit('error', 'Message not found');
      }

      const isSender = message.sender === userId;
      const isReceiver = message.receiver === userId;
      const isDeletable = new Date() - new Date(message.time) <= 30 * 60 * 1000; // 30 minutes

      if (deleteType === 'deleteForMe') {
        if (isReceiver || isSender) {
          // Mark the message as deleted for the user (receiver or sender)
          const fieldToUpdate = isReceiver ? 'deletedForReceiver' : 'deletedForSender';
          await messagesCollection.updateOne(
            { _id: ObjectId(messageId) },
            { $set: { [fieldToUpdate]: true } }
          );

          const event = isReceiver
            ? 'messageDeletedForReceiver'
            : 'messageDeletedForSender';
          socket.emit(event, { messageId });
        } else {
          return socket.emit('error', 'You cannot delete this message for yourself');
        }
      } else if (deleteType === 'deleteForEveryone') {
        if (isSender && isDeletable) {
          // Delete the message entirely
          await messagesCollection.deleteOne({ _id: ObjectId(messageId) });
          io.emit('messageDeleted', { messageId });
        } else {
          return socket.emit('error', 'You cannot delete this message for everyone after 30 menutes of sending');
        }
      } else {
        socket.emit('error', 'Invalid delete type');
      }
    } catch (error) {
      console.error('Error deleting message:', error);
      socket.emit('error', 'An error occurred while deleting the message');
    }
  });



  socket.on('disconnect', () => {
    console.log('Client disconnected');
  });
});

//Setup for AI integration

// Rate limiter
const aiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 5, // Limit each user to 5 AI requests per minute
    message: "Too many requests. Please wait a moment."
});

// AI integration
// app.js
app.post('/ask-ai', aiLimiter, async (req, res) => {
  try {
    // Make sure the question is extracted from the request
    const { question } = req.body;
    if (!question) {
      return res.status(400).json({ error: "Question is required." });
    }

    const response = await axios.post(
      "https://api.deepseek.com/v1/chat/completions",
      {
        model: "deepseek-chat",
        messages: [{ role: "user", content: question }],
        temperature: 0.7,
        max_tokens: 500,
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
          "Content-Type": "application/json",
        },
        timeout: 15000, // Increased timeout to 15 seconds (adjust as needed)
      }
    );

    // Respond with the data received from DeepSeek API
    res.json(response.data);
  } catch (error) {
    // Enhanced error logging
    console.error('DeepSeek API Error:', {
      message: error.message,
      request: error.request,
      response: error.response
        ? {
            status: error.response.status,
            data: error.response.data,
            headers: error.response.headers,
          }
        : null,
    });
    
    const errorMessage =
    error.response?.data?.error?.message || "AI request failed";
  if (errorMessage.toLowerCase().includes("insufficient balance")) {
    // Optionally, you can add custom handling for insufficient balance errors here.
    return res.status(402).json({ error: "Your account balance is insufficient. Please check your API account or upgrade your plan." });
  }
  res.status(error.response?.status || 500).json({ error: errorMessage });
 }  
});


// AI chat history for each user
app.get('/ai-chat-history/:userId', async (req, res) => {
    try {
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
});


// Setup for Post Comments
// Fetch comments for a post
app.get("/post/:postId/comments", async (req, res) => {
  try {
    const postId = req.params.postId;
    const comments = await commentsCollection.find({ postId }).toArray();
    res.status(200).json(comments);
  } catch (error) {
    console.error("Error fetching comments:", error);
    res.status(500).json({ error: "Failed to fetch comments." });
  }
});

// Add a new comment
app.post("/post/:postId/comments", async (req, res) => {
  try {
    const postId = req.params.postId;
    const { userId, username, avatar, text } = req.body;

    const newComment = {
      postId,
      userId,
      username,
      avatar,
      text,
      timestamp: new Date(),
    };

    await commentsCollection.insertOne(newComment);

    // Emit the new comment to all connected clients
    io.emit("new-comment", newComment);

    res.status(201).json(newComment);
  } catch (error) {
    console.error("Error adding comment:", error);
    res.status(500).json({ error: "Failed to add comment." });
  }
});

// Delete a comment
app.delete("/post/:postId/comments/:commentId", async (req, res) => {
  try {
    const { postId, commentId } = req.params;

    // Convert commentId to ObjectID

    const result = await commentsCollection.deleteOne({ _id: new ObjectId(commentId) });

    if (result.deletedCount === 1) {
      // Emit the deleted comment ID to all connected clients
      io.emit("delete-comment", commentId);
      res.status(200).json({ message: "Comment deleted successfully." });
    } else {
      res.status(404).json({ error: "Comment not found." });
    }
  } catch (error) {
    console.error("Error deleting comment:", error);
    res.status(500).json({ error: "Failed to delete comment." });
  }
});


// Assuming you're using Express and MongoDB
app.get("/posts", async (req, res) => {
  try {
    const posts = await commentsCollection.find().toArray(); // Fetch all posts
    const currentUserId = req.user._id; // Assuming you have the current user's ID

    const postsWithComments = await Promise.all(
      posts.map(async (post) => {
        // Check if the current user has commented on this post
        const hasCommented = await commentsCollection.findOne({
          postId: post._id,
          userId: currentUserId,
        });

        // Get the total number of comments for this post
        const commentCount = await commentsCollection.countDocuments({
          postId: post._id,
        });

        return {
          ...post,
          hasCommented: !!hasCommented, // Set `hasCommented` to true if the user has commented
          commentCount, // Add the comment count
        };
      })
    );

    res.render("your-view", { posts: postsWithComments });
  } catch (error) {
    console.error("Error fetching posts:", error);
    res.status(500).send("Internal Server Error");
  }
});

app.get("/post/:postId/comments", async (req, res) => {
  try {
    const postId = req.params.postId;
    const comments = await commentsCollection.find({ postId }).toArray();
    res.status(200).json(comments);
  } catch (error) {
    console.error("Error fetching comments:", error);
    res.status(500).json({ error: "Failed to fetch comments." });
  }
});



// Setup for uploading status 

// const uploadStory = multer({ dest: "uploads/" });
// app.use("/uploadStory", express.static("public/uploads"));

/// Upload Story Endpoint
// Upload Story Endpoint
app.post("/story/upload", upload.single("media"), async (req, res) => {
  try {
    const { textOverlay, privacy, userId } = req.body;
    const mediaFile = req.file;

    if (!mediaFile) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    // Upload file to "CDN" (here we move it to public/uploads)
    const mediaUrl = await uploadToCDN(mediaFile.path);

    // Save story to database
    const story = {
      userId: userId || "anonymous",
      mediaType: mediaFile.mimetype.startsWith("image") ? "image" : "video",
      mediaUrl,
      textOverlay,
      privacy,
      viewers: [],
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24-hour expiry
    };

    await storiesCollection.insertOne(story);
    // Optionally, if you use Socket.io, notify clients here:
    // io.emit("story-updated", story);
    res.json({ message: "Story uploaded successfully", story });
  } catch (error) {
    console.error("Error uploading story:", error);
    res.status(500).json({ error: "Failed to upload story" });
  }
});

// Function to move file to public/uploads and generate a media URL
async function uploadToCDN(filePath) {
  const fileName = path.basename(filePath);
  const destinationDir = path.join(__dirname, "public/uploads");
  
  // Ensure destination directory exists
  fs.mkdirSync(destinationDir, { recursive: true });
  
  const destination = path.join(destinationDir, fileName);
  fs.renameSync(filePath, destination);

  // Use process.env.CDN_URL if provided; otherwise, use local URL
  const cdnUrl = process.env.CDN_URL ? `${process.env.CDN_URL}/uploads/${fileName}` : `/uploads/${fileName}`;
  return cdnUrl;
}

// Endpoint to fetch active (non-expired) stories
app.get("/stories", async (req, res) => {
  try {
    const activeStories = await storiesCollection.find({
      expiresAt: { $gt: new Date() }
    }).toArray();
    res.json(activeStories);
  } catch (error) {
    console.error("Failed to fetch stories:", error);
    res.status(500).json({ error: "Failed to fetch stories" });
  }
});


app.post("/story/view", async (req, res) => {
  try {
    const { storyId, userId } = req.body;

    await storiesCollection.updateOne(
      { _id: new ObjectId(storyId) },
      { $addToSet: { viewers: userId } } // Prevent duplicate views
    );

    res.json({ message: "View recorded" });
  } catch (error) {
    res.status(500).json({ error: "Failed to record view" });
  }
});


app.post("/save-to-highlights", async (req, res) => {
  const { storyId, userId } = req.body;
  await highlightsCollection.insertOne({ storyId, userId, createdAt: new Date() });
  res.json({ message: "Story saved to highlights" });
});

setInterval(async () => {
  try {
    await storiesCollection.deleteMany({ expiresAt: { $lt: new Date() } });
    console.log("Expired stories deleted");
  } catch (error) {
    console.error("Failed to delete expired stories:", error);
  }
}, 60 * 60 * 1000); // Runs every hour




io.on("connection", (socket) => {
  console.log("A user connected:", socket.id);

  // Broadcast new story
  socket.on("new-story", async (story) => {
    await storiesCollection.insertOne(story);
    io.emit("story-updated", story); // Send update to all clients
  });

  // Track views in real-time
  socket.on("story-viewed", async ({ storyId, userId }) => {
    await storiesCollection.updateOne(
      { _id: new ObjectId(storyId) },
      { $addToSet: { viewers: userId } }
    );
    io.emit("story-viewed-update", { storyId, userId });
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});


// Setup for highlights
io.on("connection", (socket) => {
  // Save story to highlights
  socket.on("save-to-highlights", async ({ storyId, userId }) => {
    await storiesCollection.updateOne(
      { _id: new ObjectId(storyId) },
      { $set: { isHighlight: true, owner: userId } }
    );
    io.emit("highlight-updated", { storyId, userId });
  });
});


io.on("connection", (socket) => {
  console.log("A user connected:", socket.id);
  // View who viewed the story 
  socket.on("story-viewed", async ({ storyId, userId }) => {
    await storiesCollection.updateOne(
      { _id: new ObjectId(storyId) },
      { $addToSet: { viewers: userId } }
    );
    io.emit("story-viewed-update", { storyId, userId });
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});




module.exports = server