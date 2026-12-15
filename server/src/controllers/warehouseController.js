const asyncHandler = require('../utils/asyncHandler');
const warehouseService = require('../services/warehouseService');

const listWarehouses = asyncHandler(async (req, res) => {
  const result = await warehouseService.listWarehouses(req.query);
  res.status(200).json({
    success: true,
    data: result.items,
    pagination: result.pagination,
  });
});

const getWarehouse = asyncHandler(async (req, res) => {
  const warehouse = await warehouseService.getWarehouseById(req.params.id);
  res.status(200).json({
    success: true,
    data: warehouse,
  });
});

const createWarehouse = asyncHandler(async (req, res) => {
  const warehouse = await warehouseService.createWarehouse(req.body, req.user._id);
  res.status(201).json({
    success: true,
    data: warehouse,
  });
});

const updateWarehouse = asyncHandler(async (req, res) => {
  const warehouse = await warehouseService.updateWarehouse(req.params.id, req.body);
  res.status(200).json({
    success: true,
    data: warehouse,
  });
});

const deleteWarehouse = asyncHandler(async (req, res) => {
  await warehouseService.deleteWarehouse(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Warehouse deleted successfully',
  });
});

module.exports = {
  listWarehouses,
  getWarehouse,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
};
