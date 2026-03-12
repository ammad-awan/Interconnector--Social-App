const Clip = require("../models/Clip");  // Import the Clip model instead of Post
const User = require("../models/User");
const Subscribe = require("../models/Subscribe");


// Helper function to handle clip file upload
exports.handleFileUpload = (req, res, next) => {
  req.upload(req, res, (err) => {  // Using req.upload from app.js
    if (err) {
      console.error("File upload error:", err);
      req.flash("errors", "Failed to upload clip. Please try again.");
      return req.session.save(() => res.redirect("/create-clip"));
    }
    next();
  });
};

// Display create clip screen
exports.viewCreateClipScreen = function(req, res) {
  res.render("create-clip", {title: `Create Clip`});  // Render create-clip.ejs instead of create-post-media.ejs
};

// Create clip post function
exports.createClip = function(req, res) {
  console.log("Tags received from frontend:", req.body.tags);

  let clip = new Clip(req.body, req.session.user._id, req.file);  // Using Clip model
  clip.create().then((newId) => {
    req.flash("success", "New Clip is created successfully");
    req.session.save(() => res.redirect(`/clip/${newId}`));  // Redirect to the clip page after creation
  }).catch((errors) => {
    req.flash("errors", errors);
    req.session.save(() => res.redirect("/create-clip"));  // Redirect to the create clip screen on error
  });
};

exports.viewSingleClip = async function (req, res) {
  try {
    console.log("Fetching clip with ID:", req.params.id);
    const clip = await Clip.findSingleById(req.params.id);

    if (!clip.author || !clip.author.username) {
      throw new Error("Author information is missing or invalid.");
    }

    const profileUser = await User.findByUsername(clip.author.username);
    if (!profileUser) {
      throw new Error("User not found");
    }

    const [isSubscribed, relatedClips] = await Promise.all([
      req.session.user ? Subscribe.isVisitorSubscribed(profileUser._id, req.visitorId) : false,
      Clip.getRelatedClips(clip._id, clip.tags || [])
    ]);

    // Ensure relatedClips is an array and handle missing author data in related clips
    const sanitizedClips = relatedClips.map(clip => ({
      _id: clip._id,
      title: clip.title || "Untitled Clip",
      clipMedia: clip.clipMedia || "/path/to/default-video.mp4",
      views: clip.views || 0,
      createdDate: clip.createdDate || new Date(),
      author: {
        username: clip.author?.username || "Unknown Author",
        avatar: clip.author?.avatar || "/images/default-avatar.jpg"
      }
    }));
    console.log("Related Clips:", sanitizedClips);

    const isVisitorProfile = req.session.user && req.session.user.username === profileUser.username;

    res.render("single-clip-screen", {
      title: clip.title,
      clip: clip,
      profileUserName: profileUser.username,
      profileAvatar: profileUser.avatar,
      isSubscribed: isSubscribed,
      isVisitorProfile: isVisitorProfile,
      relatedClips: sanitizedClips
    });
  } catch (error) {
    console.error("Error in viewSingleClip:", error.message || error);
    res.render("404", { title: "404 Page" });
  }
};



// Edit clip post
exports.viewEditClipScreen = async function(req, res) {
  try {
    let clip = await Clip.findSingleById(req.params.id, req.visitorId);
    if (clip.isVisitorOwner) {
      res.render("edit-clip", {
        title: `Edit clip`,
        clip: clip 
      });  // Render the clip edit view
    } else {
      req.flash("errors", "You do not have permission to edit this clip");
      req.session.save(() => res.redirect("/"));
    }
  } catch {
    res.render("404", {title: `404 Page`});
  }
};

exports.editClip = function(req, res) {
  let clip = new Clip(req.body, req.visitorId, null, req.params.id);  // Using Clip model for updates
  clip.update().then((status) => {
    if (status == "success") {
      req.flash("success", "Your clip is updated successfully");
      req.session.save(() => res.redirect(`/clip/${req.params.id}/edit`));
    } else {
      clip.errors.forEach((error) => {
        req.flash("errors", error);
        req.session.save(() => res.redirect(`/clip/${req.params.id}/edit`));
      });
    }
  }).catch(() => {
    req.flash("errors", "You do not have permission to perform that action");
    req.session.save(() => res.redirect("/"));
  });
};

// Delete clip
exports.deleteClip = function(req, res) {
  Clip.delete(req.params.id, req.visitorId).then(() => {
    req.flash("success", "Clip is successfully deleted");
    req.session.save(() => res.redirect(`/profile/${req.session.user.username}`));
  }).catch(() => {
    req.flash("errors", "You do not have permission to perform that action");
    req.session.save(() => res.redirect("/"));
  });
};

// Clip search function (if needed)
exports.searchClips = function(req, res) {
  Clip.search(req.body.searchTerm).then((clips) => {
    res.json(clips);
  }).catch(() => {
    res.json([]);
  });
};
