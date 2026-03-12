const userCollection = require("../db").db().collection("users")
const subscribersCollection = require("../db").db().collection("subscribers")
const ObjectID = require("mongodb").ObjectID
const User = require("./User")

let Subscribe = function(subscribedUsername, authorId) {
   this.subscribedUsername = subscribedUsername
   this.authorId = authorId
   this.errors = []
}

Subscribe.prototype.cleanup = function() {
  if(typeof(subscribedUsername) != "string") {this.subscribedUsername == ""}
}

Subscribe.prototype.validate = async function(action) {
  // subscribedUsername must exist in database
  let subscribedAccount = await userCollection.findOne({username: this.subscribedUsername})
  if(subscribedAccount) {
    this.subscribedId = subscribedAccount._id
  }else{
    this.errors.push("You cannot subscribe a user that does not exist.")
  }
  let doesSubscribeAlreadyExist = await subscribersCollection.findOne({subscribedId: this.subscribedId, authorId: new ObjectID(this.authorId)})

  if(action == "create") {
    if(doesSubscribeAlreadyExist) {this.errors.push("You are already subscribed this user.")}
  }

  if(action == "delete") {
    if(!doesSubscribeAlreadyExist) {this.errors.push("You cannot unsubscribe someone already do not subscribe.")}
  }

  // should not be able to subscribe yourself
  if(this.subscribedId.equals(this.authorId)) {this.errors.push("You cannot subscribe yourself")}
}

Subscribe.prototype.create = function() {
    return new Promise(async(resolve, reject)=> {
        this.cleanup()
        await this.validate("create")
    
        if(!this.errors.length) {
          await subscribersCollection.insertOne({subscribedId: this.subscribedId, authorId: new ObjectID(this.authorId) })
          resolve()
        }else{
          reject(this.errors)
        }
    })
}

Subscribe.prototype.delete = function() {
    return new Promise(async(resolve, reject)=> {
        this.cleanup()
        await this.validate("delete") 
  
       if(!this.errors.length) {
          await subscribersCollection.deleteOne({subscribedId: this.subscribedId, authorId: new ObjectID(this.authorId)})
          resolve()
        }else{
          reject(this.errors)
        }
    })
}

Subscribe.isVisitorSubscribed = async function(subscribedId, visitorId) {
  let subscribedoc = await subscribersCollection.findOne({subscribedId: subscribedId, authorId: new ObjectID(visitorId)})
  if(subscribedoc) {
    return true
  }else{
    return false
  }
}

Subscribe.getSubscribersById = function(id) {
  return new Promise(async(resolve, reject)=> {
  try {
    let subscribers = await subscribersCollection.aggregate([
      {$match: {subscribedId: id}},
      {$lookup: {from: "users", localField: "authorId", foreignField: "_id", as:"userDoc"}},
       {$project:{
        username: {$arrayElemAt: ["$userDoc.username", 0]},
        email: {$arrayElemAt: ["$userDoc.email", 0]}
       }}
    ]).toArray()
   subscribers = subscribers.map(function(subscriber) {
     let user = new User(subscriber, true)
     return {username: subscriber.username, avatar: user.avatar}
   })
   resolve(subscribers)
  } catch {
   reject()
  }
  })
}

Subscribe.getSubscribedById = function(id) {
   return new Promise(async(resolve, reject)=> {
     try {
      let subscribed = await subscribersCollection.aggregate([
        {$match: {authorId: id}},
        {$lookup: {from: "users", localField: "subscribedId", foreignField: "_id", as: "userDoc"}},
        {$project: {
          username: {$arrayElemAt: ["$userDoc.username", 0]},
          email: {$arrayElemAt: ["$userDoc.email", 0]}
        }}
       ]).toArray()
       subscribed = subscribed.map(function(subscribedUser) {
         let user = new User(subscribedUser, true)
         return {username: subscribedUser.username, avatar: user.avatar}
       })
       resolve(subscribed)
     } catch {
       reject()
     }
   })
}

Subscribe.countSubscribersById = function(id) {
  return new Promise(async(resolve, reject)=> {
   let subscriberCount = await subscribersCollection.countDocuments({subscribedId: id})
   resolve(subscriberCount)
  })
}

Subscribe.countSubscribedById = function(id) {
  return new Promise(async(resolve, reject)=> {
   let subscribedCount = await subscribersCollection.countDocuments({authorId: id})
   resolve(subscribedCount)
  })
}

module.exports = Subscribe