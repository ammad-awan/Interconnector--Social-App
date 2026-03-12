const Subscribe = require("../models/Subscribe")

exports.subscribe = function(req, res) {
  let subscribe = new Subscribe(req.params.username, req.visitorId)
  subscribe.create().then(()=> {
    req.flash("success", `Successfully subscribe ${req.params.username}`)
    req.session.save(()=> {res.redirect(`/profile/${req.params.username}`)})
  }).catch((error)=> {
    req.flash("errors", error)
    req.session.save(()=> {res.redirect("/")})
  })
}

exports.unSubscribe = function(req, res) {
  let subscribe = new Subscribe(req.params.username, req.visitorId)
  subscribe.delete().then(()=> {
    req.flash("success", `Successfully unsubscribe ${req.params.username}`)
    req.session.save(()=> {res.redirect(`/profile/${req.params.username}`)})
  }).catch(()=> {
    req.flash("errors", error)
    req.session.save(()=> {res.redirect("/")})
  })
}