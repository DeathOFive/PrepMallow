// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
const CAP: usize = 65536;
static mut BUFFER: [u8; CAP] = [0; CAP];

fn grayscale(data: &mut [u8]) {
    for px in data.chunks_exact_mut(4) {
        let v = ((77 * px[0] as u32 + 150 * px[1] as u32 + 29 * px[2] as u32 + 128) >> 8) as u8;
        px[0] = v;
        px[1] = v;
        px[2] = v;
    }
}

// Single-threaded WASM interface. JS supplies at most CAP bytes, then reads
// them back synchronously. No arbitrary input pointer crosses the boundary.
#[no_mangle]
pub extern "C" fn buffer_ptr() -> *mut u8 {
    core::ptr::addr_of_mut!(BUFFER).cast::<u8>()
}
#[no_mangle]
pub extern "C" fn gray(len: usize) -> u32 {
    if len > CAP || len % 4 != 0 { return 0; }
    // Only the single-threaded WebAssembly adapter calls this entry point.
    unsafe { grayscale(core::slice::from_raw_parts_mut(buffer_ptr(), len)); }
    1
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn gray_preserves_alpha() {
        let mut rgba = [255, 0, 0, 17, 0, 255, 0, 42, 255, 255, 255, 255];
        grayscale(&mut rgba);
        assert_eq!(rgba, [77, 77, 77, 17, 149, 149, 149, 42, 255, 255, 255, 255]);
    }
    #[test] fn rejects_invalid_size() {
        assert_eq!(gray(CAP + 4), 0);
        assert_eq!(gray(3), 0);
    }
}
