const Video = require("../models/Video");  // Import the Video model instead of Post
const User = require("../models/User");
const Subscribe = require("../models/Subscribe");


// Helper function to handle video file upload
exports.handleFileUpload = (req, res, next) => {
  req.upload(req, res, (err) => {  // Using req.upload from app.js
    if (err) {
      console.error("File upload error:", err);
      req.flash("errors", "Failed to upload video. Please try again.");
      return req.session.save(() => res.redirect("/create-video"));
    }
    next();
  });
};

// Display create video screen
exports.viewCreateVideoScreen = function(req, res) {
  res.render("create-video", {title: `Create Video`});  // Render create-video.ejs instead of create-post-media.ejs
};

// Create video post function
exports.createVideo = function(req, res) {
  console.log("Tags received from frontend:", req.body.tags);

  let video = new Video(req.body, req.session.user._id, req.file);  // Using Video model instead of Post model
  video.create().then((newId) => {
    req.flash("success", "New Video is created successfully");
    req.session.save(() => res.redirect(`/video/${newId}`));  // Redirect to the video page after creation
  }).catch((errors) => {
    req.flash("errors", errors);
    req.session.save(() => res.redirect("/create-video"));  // Redirect to the create video screen on error
  });
};

exports.viewSingleVideo = async function (req, res) {
  try {
    console.log("Fetching video with ID:", req.params.id);
    const video = await Video.findSingleById(req.params.id);

    if (!video.author || !video.author.username) {
      throw new Error("Author information is missing or invalid.");
    }

    const profileUser = await User.findByUsername(video.author.username);
    if (!profileUser) {
      throw new Error("User not found");
    }

    const [isSubscribed, relatedVideos] = await Promise.all([
      req.session.user ? Subscribe.isVisitorSubscribed(profileUser._id, req.visitorId) : false,
      Video.getRelatedVideos(video._id, video.tags || [])
    ]);

    const isVisitorProfile = req.session.user && req.session.user.username === profileUser.username;

    res.render("single-video-screen", {
      title: video.title,
      video: video,
      profileUserName: profileUser.username,
      profileAvatar: profileUser.avatar,
      isSubscribed: isSubscribed,
      isVisitorProfile: isVisitorProfile,
      relatedVideos: relatedVideos
    });
  } catch (error) {
    console.error("Error in viewSingleVideo:", error.message || error);
    res.render("404", {title:`404 Page`});
  }
};


// Edit video post
exports.viewEditVideoScreen = async function(req, res) {
  try {
    let video = await Video.findSingleById(req.params.id, req.visitorId);
    if (video.isVisitorOwner) {
      res.render("edit-video", {
        title: `Edit Video`,
        video: video 
      });  // Render the video edit view
    } else {
      req.flash("errors", "You do not have permission to edit this video");
      req.session.save(() => res.redirect("/"));
    }
  } catch {
    res.render("404", {title: `404 Page`});
  }
};

exports.editVideo = function(req, res) {
  let video = new Video(req.body, req.visitorId, null, req.params.id);  // Using Video model for updates
  video.update().then((status) => {
    if (status == "success") {
      req.flash("success", "Your video is updated successfully");
      req.session.save(() => res.redirect(`/video/${req.params.id}/edit`));
    } else {
      video.errors.forEach((error) => {
        req.flash("errors", error);
        req.session.save(() => res.redirect(`/video/${req.params.id}/edit`));
      });
    }
  }).catch(() => {
    req.flash("errors", "You do not have permission to perform that action");
    req.session.save(() => res.redirect("/"));
  });
};

// Delete video post
exports.deleteVideo = function(req, res) {
  Video.delete(req.params.id, req.visitorId).then(() => {
    req.flash("success", "Video is successfully deleted");
    req.session.save(() => res.redirect(`/profile/${req.session.user.username}`));
  }).catch(() => {
    req.flash("errors", "You do not have permission to perform that action");
    req.session.save(() => res.redirect("/"));
  });
};

// Video search function (if needed)
exports.searchVideos = function(req, res) {
  Video.search(req.body.searchTerm).then((videos) => {
    res.json(videos);
  }).catch(() => {
    res.json([]);
  });
};
