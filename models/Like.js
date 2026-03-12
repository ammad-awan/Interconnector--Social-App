const postCollection = require("../db").db().collection("posts");
const likesCollection = require("../db").db().collection("likes");
const ObjectID = require("mongodb").ObjectID;

let Like = function (likedPostId, authorId) {
  this.likedPostId = likedPostId;
  this.authorId = authorId;
  this.errors = [];
};

Like.prototype.cleanup = function () {
  if (typeof this.likedPostId !== "string" || !ObjectID.isValid(this.likedPostId)) {
    this.errors.push("Invalid post ID.");
  }
};

Like.prototype.validate = async function (action) {
  let likedPost = await postCollection.findOne({ _id: new ObjectID(this.likedPostId) });
  if (likedPost) {
    this.likedId = likedPost._id;
  } else {
    this.errors.push("You cannot like a post that does not exist.");
  }

  let doesLikeAlreadyExist = await likesCollection.findOne({
    likedId: this.likedId,
    authorId: new ObjectID(this.authorId),
  });

  if (action === "create" && doesLikeAlreadyExist) {
    this.errors.push("Already liked this post.");
  }

  if (action === "delete" && !doesLikeAlreadyExist) {
    this.errors.push("You cannot unlike a post you haven't liked.");
  }
};

Like.prototype.create = function () {
  return new Promise(async (resolve, reject) => {
    this.cleanup();
    await this.validate("create");

    if (!this.errors.length) {
      await likesCollection.insertOne({
        likedId: this.likedId,
        authorId: new ObjectID(this.authorId),
      });
      resolve();
    } else {
      reject(this.errors);
    }
  });
};

Like.prototype.delete = function () {
  return new Promise(async (resolve, reject) => {
    this.cleanup();
    await this.validate("delete");

    if (!this.errors.length) {
      await likesCollection.deleteOne({
        likedId: this.likedId,
        authorId: new ObjectID(this.authorId),
      });
      resolve();
    } else {
      reject(this.errors);
    }
  });
};

const md5 = require("md5");

Like.countLikesById = async function (postId) {
  try {
    const result = await likesCollection.aggregate([
      { $match: { likedId: new ObjectID(postId) } },
      {
        $lookup: {
          from: "users",
          localField: "authorId",
          foreignField: "_id",
          as: "authorDetails",
        },
      },
      { $unwind: "$authorDetails" },
      {
        $group: {
          _id: null,
          likeCount: { $sum: 1 },
          details: {
            $push: {
              username: "$authorDetails.username",
              email: "$authorDetails.email",
              userId: "$authorDetails._id",
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          likeCount: 1,
          details: {
            $map: {
              input: "$details",
              as: "user",
              in: {
                username: "$$user.username",
                email: "$$user.email",
                userId: "$$user.userId",
                avatar: `https://gravatar.com/avatar/${md5("$$user.email")}?s=128`,
              },
            },
          },
        },
      },
    ]).toArray();

    console.log("Aggregation Result:", result); // Debugging

    if (result.length > 0) {
      return result[0];
    } else {
      return {
        likeCount: 0,
        details: [],
      };
    }
  } catch (error) {
    console.error("Error counting likes by ID and retrieving user details:", error);
    return {
      likeCount: 0,
      details: [],
    };
  }
};

Like.countLikedById = function(id) {
  return new Promise(async(resolve, reject)=> {
   let likedCount = await likesCollection.countDocuments({authorId: id})
   resolve(likedCount)
  })
}

Like.isVisitorLiked = function (postId, userId) {
  return new Promise(async (resolve, reject) => {
    try {
      const like = await likesCollection.findOne({
        likedId: new ObjectID(postId),
        authorId: new ObjectID(userId),
      });
      resolve(!!like); // Return true if the like exists, false otherwise
    } catch (error) {
      reject(error);
    }
  });
};

module.exports = Like;