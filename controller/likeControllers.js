const Like = require("../models/Like");

exports.addLike = async function (req, res) {
  try {
    let like = new Like(req.params.id, req.visitorId);
    await like.create();

    const likeData = await Like.countLikesById(like.likedId);

    res.status(200).json({
      likeCount: likeData.likeCount,
      details: likeData.details,
    });
  } catch (error) {
    console.error("Error adding like:", error);
    res.status(400).json({ error: error.message || "Could not add like." });
  }
};

exports.removeLike = async function (req, res) {
  try {
    let like = new Like(req.params.id, req.visitorId);
    await like.delete();

    const likeData = await Like.countLikesById(like.likedId);

    res.status(200).json({
      likeCount: likeData.likeCount,
      details: likeData.details,
    });
  } catch (error) {
    console.error("Error removing like:", error);
    res.status(400).json({ error: error.message || "Could not remove like." });
  }
};

exports.showLikesPage = async (req, res) => {
  try {
    const postId = req.params.postId;
    const likeData = await Like.countLikesById(postId); // Fetch likes data
    console.log("Like Data:", likeData); // Debugging

    // Return the likes data in the expected format
    res.status(200).json({
      likeCount: likeData.likeCount,
      details: likeData.details, // Array of user details
    });
  } catch (error) {
    console.error("Error fetching likes:", error);
    res.status(500).json({ error: "Failed to retrieve likes." });
  }
};