function closeClient(client) {
  if (client) {
    client.close();
  }
}

function sendServerError(res, err) {
  console.log(err);
  if (res.headersSent) {
    return;
  }
  res.status(500).render('error', {
    message: 'Something went wrong. Please try again later.',
    error: {}
  });
}

module.exports = {
  closeClient,
  sendServerError
};
