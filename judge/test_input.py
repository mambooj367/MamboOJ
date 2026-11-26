"""Decode versioned private test inputs returned by the queue."""

import base64
import binascii
import zlib

GZIP_INPUT_CAPABILITY = "_gzip_input_v1"
MAX_UNPACKED_INPUT = 48 * 1024 * 1024


def decode_test_input(case):
    if "input_encoding" not in case:
        return case["input"].encode()
    if case["input_encoding"] != "gzip-base64":
        raise ValueError("Unknown testcase input encoding")

    try:
        compressed = base64.b64decode(case["input"], validate=True)
        stream = zlib.decompressobj(wbits=31)
        data = stream.decompress(compressed, MAX_UNPACKED_INPUT + 1)
    except (binascii.Error, zlib.error) as exc:
        raise ValueError("Invalid compressed testcase input") from exc
    if len(data) > MAX_UNPACKED_INPUT or not stream.eof or stream.unused_data:
        raise ValueError("Invalid size or incomplete compressed testcase input")
    return data
