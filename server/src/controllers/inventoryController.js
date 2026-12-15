const asyncHandler = require('../utils/asyncHandler');
const inventoryService = require('../services/inventoryService');

const listInventory = asyncHandler(async (req, res) => {
  const result = await inventoryService.listInventory(req.query);
  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

const listMovements = asyncHandler(async (req, res) => {
  const result = await inventoryService.listMovements(req.query);
  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

const adjustInventory = asyncHandler(async (req, res) => {
  const result = await inventoryService.adjustStock({
    ...req.body,
    userId: req.user._id,
  });
  res.status(200).json({
    success: true,
    data: result,
  });
});

const transferStock = asyncHandler(async (req, res) => {
  const result = await inventoryService.transferStock({
    ...req.body,
    userId: req.user._id,
  });
  res.status(200).json({
    success: true,
    data: result,
  });
});

module.exports = {
  listInventory,
  listMovements,
  adjustInventory,
  transferStock,
};
