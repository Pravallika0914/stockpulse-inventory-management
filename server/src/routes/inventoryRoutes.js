const express = require('express');
const inventoryController = require('../controllers/inventoryController');
const { authenticate } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  adjustInventorySchema,
  transferStockSchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
} = require('../validators/inventoryValidators');

const router = express.Router();

router.use(authenticate);

router.get('/', validate({ query: listInventoryQuerySchema }), inventoryController.listInventory);
router.get(
  '/movements',
  validate({ query: listMovementsQuerySchema }),
  inventoryController.listMovements
);
router.post(
  '/adjust',
  validate({ body: adjustInventorySchema }),
  inventoryController.adjustInventory
);
router.post(
  '/transfer',
  validate({ body: transferStockSchema }),
  inventoryController.transferStock
);

module.exports = router;
