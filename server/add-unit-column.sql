-- Thêm cột unit vào bảng order_items nếu chưa có
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'order_items' AND column_name = 'unit'
    ) THEN
        ALTER TABLE order_items ADD COLUMN unit text NOT NULL DEFAULT 'cái';
    END IF;
END $$;

-- Cập nhật các bản ghi cũ không có unit (nếu có)
UPDATE order_items SET unit = 'cái' WHERE unit IS NULL OR unit = '';
