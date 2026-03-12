const dotenv = require("dotenv")
dotenv.config()
const mongodb = require("mongodb")

mongodb.connect(process.env.CONNECTIONSTRING,{useNewUrlParser : true, useUnifiedTopology : true}, function(err , client){
 module.exports = client
    console.log("Connected to MongoDB successfully")
 const app = require("./app")
 app.listen(process.env.PORT , function(){
    console.log("Server is running on port 3000")
 })
})
