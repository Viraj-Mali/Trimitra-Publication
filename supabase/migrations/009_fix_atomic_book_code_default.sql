-- ============================================================================
-- Trimitra Publication - Migration 009: Forward Fix for Atomic Book Code Default
-- Fixes:
--   Passing NULL for book_code in create_book_with_inventory() overrode the
--   column DEFAULT ('BK' || lpad(nextval('public.book_code_seq')::text, 3, '0')).
--   This forward migration preserves 008 history and applies coalesce(..., nextval).
-- ============================================================================

create or replace function public.create_book_with_inventory(
  p_book jsonb,
  p_available_stock int,
  p_low_stock_threshold int default 5,
  p_cover_images jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_book public.books%rowtype;
  v_img jsonb;
  v_idx int := 0;
begin
  if p_available_stock is null or p_available_stock < 0 then
    raise exception 'available_stock must be >= 0';
  end if;

  if p_low_stock_threshold is null or p_low_stock_threshold < 0 then
    raise exception 'low_stock_threshold must be >= 0';
  end if;

  insert into public.books (
    book_code,
    title,
    slug,
    author_name,
    description,
    category_id,
    language,
    page_count,
    mrp,
    selling_price,
    discount_percent,
    isbn,
    sample_pdf_url,
    publication_date,
    edition,
    weight_grams,
    is_featured,
    is_active
  )
  values (
    coalesce(
      nullif(p_book->>'book_code', ''),
      'BK' || lpad(nextval('public.book_code_seq')::text, 3, '0')
    ),
    p_book->>'title',
    p_book->>'slug',
    p_book->>'author_name',
    p_book->>'description',
    nullif(p_book->>'category_id', '')::uuid,
    p_book->>'language',
    (p_book->>'page_count')::int,
    (p_book->>'mrp')::numeric,
    (p_book->>'selling_price')::numeric,
    (p_book->>'discount_percent')::int,
    nullif(p_book->>'isbn', ''),
    nullif(p_book->>'sample_pdf_url', ''),
    nullif(p_book->>'publication_date', '')::date,
    coalesce(nullif(p_book->>'edition', ''), '1st Edition'),
    (p_book->>'weight_grams')::int,
    coalesce((p_book->>'is_featured')::boolean, false),
    coalesce((p_book->>'is_active')::boolean, true)
  )
  returning * into v_book;

  insert into public.inventory (
    book_id,
    available_stock,
    low_stock_threshold
  )
  values (
    v_book.id,
    p_available_stock,
    p_low_stock_threshold
  );

  if p_cover_images is not null and jsonb_typeof(p_cover_images) = 'array' then
    for v_img in select * from jsonb_array_elements(p_cover_images)
    loop
      insert into public.book_images (
        book_id,
        image_url,
        alt_text,
        is_primary,
        sort_order
      )
      values (
        v_book.id,
        v_img->>'image_url',
        coalesce(nullif(v_img->>'alt_text', ''), v_book.title),
        case when v_idx = 0 then true else coalesce((v_img->>'is_primary')::boolean, false) end,
        v_idx
      );
      v_idx := v_idx + 1;
    end loop;
  end if;

  return to_jsonb(v_book);
end;
$$;

revoke all on function public.create_book_with_inventory(jsonb, int, int, jsonb) from public, anon, authenticated;
grant execute on function public.create_book_with_inventory(jsonb, int, int, jsonb) to service_role;
