package main

// MSIX builds set this at link time. Portable builds keep the default.
var distributionChannel = "portable"

const storeProductID = "9P2G1TVC1ZPX"

func isStoreBuild() bool { return distributionChannel == "store" }
