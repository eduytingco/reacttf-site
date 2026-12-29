module.exports = {
  port: 5500,
  proxy: {
    "/": "http://localhost:3000",
  },
};
