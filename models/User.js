const bcrypt = require("bcryptjs")
const userCollection = require("../db").db().collection("users")
const validator = require("validator")
const md5 = require("md5")
const ObjectID = require("mongodb").ObjectID;

let User = function(data , getAvatar){
  this.data = data
  this.errors = []
  if(getAvatar == undefined) {getAvatar = false}
  if(getAvatar) {this.getAvatar()}
}

User.prototype.cleanUp = function() {
  if (typeof(this.data.username) != "string") {this.data.username = ""}
  if (typeof(this.data.email) != "string") {this.data.email = ""}
  if (typeof(this.data.password) != "string") {this.data.password = ""}
  if (typeof(this.data.confirmPassword) != "string") {this.data.confirmPassword = ""}


  // Get rid of any bogous properties
  this.data = {
    username : this.data.username.trim().toLowerCase(),
    email : this.data.email.trim().toLowerCase(),
    password : this.data.password,
    confirmPassword : this.data.confirmPassword
  }
}

User.prototype.validation = function(){
  return new Promise(async (resolve , reject) => {
    if (this.data.username == "") {this.errors.push("You must provide a username")}
    if (this.data.username != "" && !validator.isAlphanumeric(this.data.username)) {this.errors.push("Username only contains latters and numbers")}
    if (!validator.isEmail(this.data.email)) {this.errors.push("You must provide a valid email")}
    if (this.data.password == "") {this.errors.push("You must provide a password")}
    if (this.data.password.length > 0 && this.data.password.length < 12) {this.errors.push("Password must be atleast 12 characters")}
    if (this.data.password.length > 50) {this.errors.push("Password cannot exceed 50 characters")}
    if (this.data.confirmPassword == "") {this.errors.push("You must provide a re-enter password to confirm")}
    if (this.data.confirmPassword.length > 0 && this.data.confirmPassword.length < 12) {this.errors.push("Password did not match")}
    if (this.data.confirmPassword.length > 50) {this.errors.push("Confirm Password cannot exceed 50 characters")}
    if (this.data.username.length > 0 && this.data.username.length < 3) {this.errors.push("Username must be atleast 3 characters")}
    if (this.data.username.length > 15) {this.errors.push("Username cannot exceed more than 15 characters")}
    if(this.data.password != this.data.confirmPassword) {this.errors.push("Password did not match, enter the same password to confirm")}

    //Only if the username is valid then check to see if it's already taken
    if(this.data.username.length > 2 && this.data.username.length < 16 && validator.isAlphanumeric(this.data.username)){
     let usernameExists = await userCollection.findOne({username: this.data.username})
     if(usernameExists){this.errors.push("Sorry this username is already taken")}
    }
   //Only if email is valid then check to see if it's already taken
    if(validator.isEmail(this.data.email)){
     let emailExists = await userCollection.findOne({email: this.data.email})
       if(emailExists){this.errors.push("Sorry this email is already being used")}
    }
  //  //Check that the password and confirmPassword is same or not
  //   if(this.data.password.length != "" && this.data.password.length >= 12 && this.data.password.length <= 50 && this.data.password.length != "" && this.data.confirmPassword.length >= 12 && this.data.confirmPassword.length <= 50) {
  //     if(this.data.password == this.data.confirmPassword) {
        
  //     }
  //   }
    resolve()
   })
}

User.prototype.login = function(){
  return new Promise((resolve, reject) => {
    this.cleanUp()
  userCollection.findOne({email : this.data.email}).then((attemptedUser) => {
    if(attemptedUser && bcrypt.compareSync(this.data.password, attemptedUser.password)){
      this.data = attemptedUser
      this.getAvatar()
      resolve("Congrats!")
     }else{
       reject("Sorry invalid email / password")
     }
  }).catch(function(){
    reject("Sorry try again later")
  })
  })
}

User.prototype.signup = function(){
  return new Promise(async (resolve , reject) => {
    // Step 1 : Validate User data
    this.cleanUp()
    await this.validation()

    // Step 2 : Only if there is no validation error
    // than save the data into Database
    if(!this.errors.length) {
      // hash the password
      let salt = bcrypt.genSaltSync(10)
      this.data.password = bcrypt.hashSync(this.data.password, salt)
      // Remove confirmPassword before saving data into database
      delete this.data.confirmPassword
      // saving data into data base
      await userCollection.insertOne(this.data)
      this.getAvatar()
      resolve()
    }else{
      reject(this.errors)
    }
}
)
}

User.prototype.getAvatar = function(){
  this.avatar = `https://gravatar.com/avatar/${md5(this.data.email)}?s=128`
}

User.findByUsername = function(username) {
   return new Promise(function(resolve, reject) {
     if(typeof(username) != "string") {
      reject()
      return
     }
     userCollection.findOne({username: username}).then(function(userDoc) {
      if(userDoc) {
       userDoc = new User(userDoc, true)
       userDoc = {
        _id: userDoc.data._id,
        username: userDoc.data.username,
        avatar: userDoc.avatar
       }
        resolve(userDoc)
      }else{
        reject()
      }
     }).catch(function() {
        reject()
     })
   })
}


User.findById = function(id) {
  return new Promise(function(resolve, reject) {
    if (typeof(id) !== "string") {
      reject();
      return;
    }

    userCollection.findOne({ _id: new ObjectID(id)}).then(function(userDoc) {
      if (userDoc) {
        
        userDoc = new User(userDoc, true);
        userDoc = {
          _id: userDoc.data._id,
          username: userDoc.data.username,
          avatar: userDoc.avatar
        };
        console.log("User found:", userDoc); // Log the user document
        resolve(userDoc);
      } else {
        console.log("User not found for ID:", id); // Log if no user is found
        reject();
      }
    }).catch(function() {
      console.error("Error finding user with ID:", id); // Log any errors
      reject();
    });
  });
};


module.exports = User