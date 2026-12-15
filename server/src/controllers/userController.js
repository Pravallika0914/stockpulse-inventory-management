const asyncHandler = require('../utils/asyncHandler');
const authService = require('../services/authService');

const listUsers = asyncHandler(async (req, res) => {
  const result = await authService.listUsers(req.query);
  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

const updateUserRole = asyncHandler(async (req, res) => {
  const user = await authService.updateUserRole(req.params.id, req.body.role, req.user._id);
  res.status(200).json({
    success: true,
    data: user,
  });
});

const updateUserStatus = asyncHandler(async (req, res) => {
  const user = await authService.updateUserStatus(
    req.params.id,
    req.body.isActive,
    req.user._id
  );
  res.status(200).json({
    success: true,
    data: user,
  });
});

module.exports = {
  listUsers,
  updateUserRole,
  updateUserStatus,
};
