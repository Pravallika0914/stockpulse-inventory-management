const express = require('express');
const userController = require('../controllers/userController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParamsSchema } = require('../validators/common');
const {
  listUsersQuerySchema,
  updateUserRoleSchema,
  updateUserStatusSchema,
} = require('../validators/authValidators');

const router = express.Router();

router.use(authenticate, authorize('admin'));

router.get('/', validate({ query: listUsersQuerySchema }), userController.listUsers);
router.patch(
  '/:id/role',
  validate({ params: idParamsSchema, body: updateUserRoleSchema }),
  userController.updateUserRole
);
router.patch(
  '/:id/status',
  validate({ params: idParamsSchema, body: updateUserStatusSchema }),
  userController.updateUserStatus
);

module.exports = router;
