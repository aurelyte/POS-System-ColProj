const router = require('express').Router();
const { login, getMe } = require('../controllers/authController');
const auth = require('../middleware/auth');

const { status, setup } = require("../controllers/setupController");
router.get("/setup", status);
router.post("/setup", setup);
router.post('/login', login);
router.get('/me', auth, getMe);

module.exports = router;
