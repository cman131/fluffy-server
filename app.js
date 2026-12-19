var express = require('express');
var path = require('path');
var logger = require('morgan');
var cookieParser = require('cookie-parser');

var routes = require('./routes/index');
var eventCode = require('./services/event-code');
var eventDetails = require('./services/event-details');

var EVENT_CODE_MIN_LENGTH = eventCode.EVENT_CODE_MIN_LENGTH;
var EVENT_CODE_MAX_LENGTH = eventCode.EVENT_CODE_MAX_LENGTH;
var EVENT_CODE_HTML_PATTERN = eventCode.EVENT_CODE_HTML_PATTERN;

var db = require('mongodb').MongoClient;

var app = express();

// Make our db accessible to our router
app.use(function(req,res,next){
  req.db = db;
  next();
});

// Expose the request path to views so the layout can mark the current nav item
app.use(function(req, res, next) {
  res.locals.currentPath = req.path;
  next();
});

// Event code rules shared by every form (see views/form-fields.pug)
app.locals.codeMinLength = EVENT_CODE_MIN_LENGTH;
app.locals.codeMaxLength = EVENT_CODE_MAX_LENGTH;
app.locals.codePattern = EVENT_CODE_HTML_PATTERN;

// Event detail limits shared with the edit form (see services/event-details.js)
app.locals.eventNameMaxLength = eventDetails.EVENT_NAME_MAX_LENGTH;
app.locals.eventDescriptionMaxLength = eventDetails.EVENT_DESCRIPTION_MAX_LENGTH;

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'pug');

// Behind nginx on the same host: trust X-Forwarded-* only from the loopback proxy.
app.set('trust proxy', 'loopback');

app.use(logger(app.get('env') === 'production' ? 'combined' : 'dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

app.use('/', routes);

// catch 404 and forward to error handler
app.use(function(req, res, next) {
  var err = new Error('Not Found');
  err.status = 404;
  next(err);
});

// error handlers

// development error handler
// will print stacktrace
if (app.get('env') === 'development') {
  app.use(function(err, req, res, next) {
    res.status(err.status || 500);
    res.render('error', {
      message: err.message,
      status: err.status || 500,
      error: err
    });
  });
}

// production error handler
// no stacktraces leaked to user
app.use(function(err, req, res, next) {
  res.status(err.status || 500);
  res.render('error', {
    message: err.message,
    status: err.status || 500,
    error: {}
  });
});


module.exports = app;
