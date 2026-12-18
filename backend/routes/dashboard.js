const router = require('express').Router();
const { getDashboard } = require('../controllers/dashboardController');
const auth = require('../middleware/auth');

const { requireOwner } = require('../middleware/roleCheck');
router.get('/', auth, requireOwner, getDashboard);

module.exports = router;
