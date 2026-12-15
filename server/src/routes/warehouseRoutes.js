const express = require('express');
const warehouseController = require('../controllers/warehouseController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { idParamsSchema } = require('../validators/common');
const {
  createWarehouseSchema,
  updateWarehouseSchema,
  listWarehousesQuerySchema,
} = require('../validators/warehouseValidators');

const router = express.Router();

router.use(authenticate);

router.get('/', validate({ query: listWarehousesQuerySchema }), warehouseController.listWarehouses);
router.get('/:id', validate({ params: idParamsSchema }), warehouseController.getWarehouse);
router.post(
  '/',
  authorize('admin'),
  validate({ body: createWarehouseSchema }),
  warehouseController.createWarehouse
);
router.put(
  '/:id',
  authorize('admin'),
  validate({ params: idParamsSchema, body: updateWarehouseSchema }),
  warehouseController.updateWarehouse
);
router.delete(
  '/:id',
  authorize('admin'),
  validate({ params: idParamsSchema }),
  warehouseController.deleteWarehouse
);

module.exports = router;
